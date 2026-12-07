"""
Hackathon scraper for PickMe.

Sources (all produce REAL, working URLs):
  - Devpost API      (devpost.com/api/hackathons)   - online, global, real URLs
  - Devfolio         (devfolio.co/hackathons)       - __NEXT_DATA__, India/IIT fests
  - MLH              (mlh.io/seasons/2026|2027)     - schema.org data, real URLs

Output: scraper/output/hackathons.json

Run: python scraper/scrape.py
"""

from __future__ import annotations

import json
import os
import re
import sys
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse, parse_qs, urlunparse

import requests
from bs4 import BeautifulSoup

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(BASE_DIR)
OUTPUT_DIR = os.path.join(BASE_DIR, "output")
OUTPUT_FILE = os.path.join(OUTPUT_DIR, "hackathons.json")
# Also copy into the Next.js public folder so local/production builds serve it
PUBLIC_FILE = os.path.join(PROJECT_DIR, "web", "public", "data", "hackathons.json")
# Bundled snapshot imported by the UI for an instant first render
BUNDLED_FILE = os.path.join(PROJECT_DIR, "web", "data", "hackathons.json")

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Accept-Encoding": "gzip, deflate",
    "Referer": "https://www.google.com/",
}

HEADERS_JSON = {**HEADERS, "Accept": "application/json, text/plain, */*"}

REQUEST_TIMEOUT = 25
FUTURE_WINDOW_DAYS = 365


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def parse_iso(date_str: Optional[str]) -> Optional[str]:
    """Normalize an ISO-ish date string; return None if unparseable."""
    if not date_str:
        return None
    s = date_str.strip()
    for fmt in (
        "%Y-%m-%dT%H:%M:%S%z",
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d",
    ):
        try:
            dt = datetime.strptime(s, fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.isoformat()
        except ValueError:
            continue
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.isoformat()
    except ValueError:
        return None


MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


def parse_date_range(text: str) -> tuple[Optional[str], Optional[str]]:
    """Parse Devpost-style ranges:
       "Oct 27 - Dec 22, 2026"        -> (2026-10-27, 2026-12-22)
       "Nov 11, 2026 - Jan 11, 2027"  -> (2026-11-11, 2027-01-11)
    Returns (start_iso, end_iso) at 00:00 UTC.
    """
    if not text:
        return None, None

    m = re.match(
        r"([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?\s*-\s*([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})",
        text.strip(),
    )
    if m:
        m1, d1, y1, m2, d2, y2 = m.groups()
        month1 = MONTHS.get(m1[:3].lower())
        month2 = MONTHS.get(m2[:3].lower())
        if month1 and month2:
            year1 = int(y1) if y1 else int(y2)
            try:
                start = datetime(year1, month1, int(d1), tzinfo=timezone.utc)
                # Devpost gives date-only ranges: treat the last day as open
                # until 23:59:59 UTC instead of midnight.
                end = datetime(int(y2), month2, int(d2), 23, 59, 59, tzinfo=timezone.utc)
                return start.isoformat(), end.isoformat()
            except ValueError:
                pass
    return None, None


def clean(text: Optional[str]) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def stable_id(*parts: str) -> str:
    raw = "|".join(p for p in parts if p)
    return re.sub(r"[^a-z0-9]+", "-", raw.lower()).strip("-")[:90]


def is_future(start_iso: Optional[str], end_iso: Optional[str]) -> bool:
    """Keep events that haven't ended yet (or have no dates)."""
    now = now_utc()
    if end_iso:
        try:
            dt = datetime.fromisoformat(end_iso)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt >= now
        except ValueError:
            pass
    if start_iso:
        try:
            dt = datetime.fromisoformat(start_iso)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt >= now - timedelta(days=1) and dt <= now + timedelta(days=FUTURE_WINDOW_DAYS)
        except ValueError:
            pass
    return True


def has_keyword(text: str, keywords: List[str]) -> bool:
    """Whole-word keyword match (so e.g. 'ai' doesn't match 'entertainment')."""
    return any(re.search(rf"\b{re.escape(kw)}\b", text) for kw in keywords)


IOT_KEYWORDS = ["internet of things", "iot", "smart home", "sensors"]
EMBEDDED_KEYWORDS = [
    "hardware", "embedded", "firmware", "microcontroller", "arduino",
    "raspberry pi", "robotics", "fpga", "pcb",
]
AI_KEYWORDS = [
    "artificial intelligence", "machine learning", "ai", "llm", "generative",
    "gpt", "neural", "data science", "deep learning",
]


def theme_from_keywords(title: str, description: str = "", devpost_themes: Optional[List[str]] = None) -> str:
    """Classify into AI / IoT / Embedded / Open to All.

    Specific hardware themes (IoT, embedded) take precedence over AI when an
    event is tagged with both, so those filters remain useful.
    """
    # Devpost provides explicit theme names
    if devpost_themes:
        joined = " ".join(devpost_themes).lower()
        if has_keyword(joined, IOT_KEYWORDS):
            return "IoT"
        if has_keyword(joined, EMBEDDED_KEYWORDS):
            return "Embedded"
        if has_keyword(joined, AI_KEYWORDS):
            return "AI"

    text = f"{title} {description}".lower()
    if has_keyword(text, IOT_KEYWORDS):
        return "IoT"
    if has_keyword(text, EMBEDDED_KEYWORDS):
        return "Embedded"
    if has_keyword(text, AI_KEYWORDS):
        return "AI"
    return "Open to All"


def strip_utms(url: str) -> str:
    """Remove tracking params from MLH event URLs."""
    try:
        p = urlparse(url)
        q = {k: v for k, v in parse_qs(p.query).items()
             if not k.startswith("utm_") and k not in ("ref", "gclid", "fbclid")}
        query = "&".join(f"{k}={v[0]}" for k, v in q.items())
        return urlunparse((p.scheme, p.netloc, p.path, p.params, query, ""))
    except Exception:
        return url


def make_record(
    title: str,
    start: Optional[str],
    end: Optional[str],
    url: str,
    source: str,
    mode: str,
    location: str,
    theme: str,
    participants: str = "",
    prizes: str = "",
    institute: str = "",
    description: str = "",
) -> Dict[str, Any]:
    return {
        "id": stable_id(source, title, start or ""),
        "title": clean(title),
        "start": start,
        "end": end,
        "url": url,
        "source": source,
        "mode": mode,
        "location": clean(location),
        "theme": theme,
        "description": clean(description),
        "prizes": clean(prizes),
        "participants": str(participants) if participants else "",
        "institute": clean(institute),
        "scraped_at": now_utc().isoformat(),
    }


def extract_institute(text: str) -> str:
    """Try to find an IIT/BITS/IIIT/NIT mention."""
    m = re.search(r"(IIT\s+[A-Za-z]+|BITS\s+[A-Za-z]+|IIIT\s+[A-Za-z]+|NIT\s+[A-Za-z]+)", text, re.IGNORECASE)
    return m.group(0) if m else ""


def fetch_json(url: str) -> Optional[dict]:
    try:
        r = requests.get(url, headers=HEADERS_JSON, timeout=REQUEST_TIMEOUT)
        r.raise_for_status()
        return r.json()
    except Exception as e:
        print(f"[WARN] fetch_json failed {url}: {e}", file=sys.stderr)
        return None


def fetch_html(url: str) -> Optional[str]:
    try:
        r = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
        r.raise_for_status()
        return r.text
    except Exception as e:
        print(f"[WARN] fetch_html failed {url}: {e}", file=sys.stderr)
        return None


# ---------------------------------------------------------------------------
# Devpost (API — real URLs, themes, prizes, participant counts)
# ---------------------------------------------------------------------------

def scrape_devpost(max_pages: int = 8) -> List[Dict[str, Any]]:
    records: List[Dict[str, Any]] = []
    seen = set()

    for page in range(1, max_pages + 1):
        data = fetch_json(f"https://devpost.com/api/hackathons?page={page}")
        if not data:
            break
        hackathons = data.get("hackathons", [])
        if not hackathons:
            break

        for h in hackathons:
            try:
                title = h.get("title", "")
                url = h.get("url", "")
                if not title or not url or url in seen:
                    continue

                # Only open/upcoming hackathons
                state = h.get("open_state", "")
                if state not in ("open", "upcoming"):
                    continue

                seen.add(url)

                start, end = parse_date_range(h.get("submission_period_dates", ""))
                if not is_future(start, end):
                    continue

                loc = (h.get("displayed_location") or {}).get("location", "")
                mode = "Online" if "online" in loc.lower() else "Offline"

                themes = [t.get("name", "") for t in h.get("themes", []) if isinstance(t, dict)]
                theme = theme_from_keywords(title, "", themes)

                org = h.get("organization_name", "")
                registrations = h.get("registrations_count") or 0
                prize = re.sub(r"<[^>]+>", "", h.get("prize_amount") or "")

                records.append(make_record(
                    title=title,
                    start=start,
                    end=end,
                    url=url,
                    source="Devpost",
                    mode=mode,
                    location=loc,
                    theme=theme,
                    participants=f"{registrations:,}" if registrations else "",
                    prizes=prize,
                    description=org,
                ))
            except Exception as e:
                print(f"[WARN] Devpost record error: {e}", file=sys.stderr)

    print(f"[INFO] Devpost: {len(records)} hackathons")
    return records


# ---------------------------------------------------------------------------
# Devfolio (__NEXT_DATA__ — real URLs, IIT/India fests)
# ---------------------------------------------------------------------------

def scrape_devfolio() -> List[Dict[str, Any]]:
    records: List[Dict[str, Any]] = []
    html = fetch_html("https://devfolio.co/hackathons")
    if not html:
        print("[INFO] Devfolio: 0 (fetch failed)")
        return records

    m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', html, re.DOTALL)
    if not m:
        print("[INFO] Devfolio: 0 (no __NEXT_DATA__)")
        return records

    try:
        data = json.loads(m.group(1))
        queries = data.get("props", {}).get("pageProps", {}).get("dehydratedState", {}).get("queries", [])
        events = []
        for q in queries:
            state_data = q.get("state", {}).get("data", {})
            if isinstance(state_data, dict):
                for v in state_data.values():
                    if isinstance(v, list):
                        events.extend(v)
            elif isinstance(state_data, list):
                events.extend(state_data)
    except Exception as e:
        print(f"[WARN] Devfolio parse error: {e}", file=sys.stderr)
        return records

    seen = set()
    for h in events:
        try:
            if not isinstance(h, dict):
                continue
            title = h.get("name", "")
            slug = h.get("slug", "")
            if not title or not slug or slug in seen:
                continue
            seen.add(slug)

            start = parse_iso(h.get("starts_at"))
            end = parse_iso(h.get("ends_at"))
            if not is_future(start, end):
                continue

            is_online = h.get("is_online")
            mode = "Online" if is_online else "Offline"

            theme = theme_from_keywords(title, "", [
                t.get("theme", {}).get("name", "")
                for t in (h.get("themes") or [])
                if isinstance(t, dict) and isinstance(t.get("theme"), dict)
            ])

            participants = h.get("participants_count") or 0
            # Devfolio hackathons live at https://{slug}.devfolio.co
            url = f"https://{slug}.devfolio.co"

            records.append(make_record(
                title=title,
                start=start,
                end=end,
                url=url,
                source="Devfolio",
                mode=mode,
                location="Online" if is_online else "India",
                theme=theme,
                participants=str(participants),
                institute=extract_institute(title),
            ))
        except Exception as e:
            print(f"[WARN] Devfolio record error: {e}", file=sys.stderr)

    print(f"[INFO] Devfolio: {len(records)} hackathons")
    return records


# ---------------------------------------------------------------------------
# MLH (schema.org on season pages — real URLs)
# ---------------------------------------------------------------------------

def scrape_mlh() -> List[Dict[str, Any]]:
    records: List[Dict[str, Any]] = []

    for season in ("2026", "2027"):
        html = fetch_html(f"https://mlh.io/seasons/{season}/events")
        if not html:
            continue

        soup = BeautifulSoup(html, "lxml")
        events = soup.find_all(attrs={"itemtype": "https://schema.org/Event"})

        for ev in events:
            try:
                link = ev if ev.name == "a" else ev.find("a", href=True)
                href = link.get("href") if link else None
                if not href:
                    continue

                # Event name lives in the utm_content param
                q = parse_qs(urlparse(href).query)
                name = (q.get("utm_content") or [""])[0]
                if not name:
                    # fall back to slug
                    slug = urlparse(href).path.rstrip("/").split("/")[-1]
                    name = re.sub(r"^\d+-", "", slug).replace("-", " ").title()
                if not name:
                    continue

                start_meta = ev.find("meta", attrs={"itemprop": "startDate"})
                end_meta = ev.find("meta", attrs={"itemprop": "endDate"})
                start = parse_iso(start_meta.get("content")) if start_meta else None
                end = parse_iso(end_meta.get("content")) if end_meta else None
                if not is_future(start, end):
                    continue

                att = ev.find("meta", attrs={"itemprop": "eventAttendanceMode"})
                att_val = att.get("content", "") if att else ""
                if "Online" in att_val:
                    mode = "Online"
                elif "Offline" in att_val:
                    mode = "Offline"
                else:
                    mode = "Hybrid"

                url = strip_utms(href)
                # Strip query junk entirely for cleanliness
                url = url.split("?")[0]

                records.append(make_record(
                    title=name,
                    start=start,
                    end=end,
                    url=url,
                    source="MLH",
                    mode=mode,
                    location="" if mode == "Online" else "TBA",
                    theme=theme_from_keywords(name),
                    description="Major League Hacking event",
                ))
            except Exception as e:
                print(f"[WARN] MLH record error: {e}", file=sys.stderr)

    # Dedup (same event may appear on multiple season pages)
    seen = set()
    unique = []
    for r in records:
        key = (r["title"].lower(), r["start"])
        if key in seen:
            continue
        seen.add(key)
        unique.append(r)

    print(f"[INFO] MLH: {len(unique)} hackathons")
    return unique


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def dedupe(records: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    seen = set()
    out = []
    for r in records:
        key = (r["title"].lower(), r["start"] or "")
        if key in seen:
            continue
        seen.add(key)
        out.append(r)
    return out


def main() -> None:
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    all_records: List[Dict[str, Any]] = []
    for fn in (scrape_devpost, scrape_devfolio, scrape_mlh):
        try:
            all_records.extend(fn())
        except Exception as e:
            print(f"[ERROR] {fn.__name__} crashed: {e}", file=sys.stderr)

    all_records = dedupe(all_records)
    # Soonest deadline first so open/upcoming hackathons are at the top
    all_records.sort(key=lambda r: (r["end"] or r["start"] or "9999", r["title"]))

    output = {
        "updated_at": now_utc().isoformat(),
        "total": len(all_records),
        "hackathons": all_records,
    }
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)

    # Keep the Next.js public copy in sync
    os.makedirs(os.path.dirname(PUBLIC_FILE), exist_ok=True)
    with open(PUBLIC_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)

    # Keep the build-time bundled snapshot in sync too
    os.makedirs(os.path.dirname(BUNDLED_FILE), exist_ok=True)
    with open(BUNDLED_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)

    print(f"\n[INFO] Total: {len(all_records)} hackathons -> {OUTPUT_FILE}")
    print(f"[INFO] Copied to {PUBLIC_FILE}")
    print(f"[INFO] Copied to {BUNDLED_FILE}")


if __name__ == "__main__":
    main()
