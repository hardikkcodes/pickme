import staticData from "@/data/hackathons.json"

export interface Hackathon {
  id: string
  title: string
  start: string | null
  end: string | null
  url: string
  source: string
  mode: string
  location: string
  theme: string
  description: string
  prizes: string
  participants: string
  institute: string
  scraped_at: string | null
}

export interface HackathonsResponse {
  updated_at: string | null
  total: number
  hackathons: Hackathon[]
}

/**
 * Build-time snapshot committed by the daily scraper. Used for the very first
 * render so the table is never empty/loading, then replaced by fresh data.
 */
export const INITIAL_DATA = staticData as unknown as HackathonsResponse

/**
 * Fetch hackathons data.
 *
 * Priority:
 *  1. NEXT_PUBLIC_GITHUB_REPO set → fetch from raw.githubusercontent.com
 *     (updated daily by GitHub Actions, no redeploy needed)
 *  2. Fallback → /data/hackathons.json served from web/public/data
 *     (bundled at build time; always works in dev and production)
 */
export async function fetchHackathons(bustCache = false): Promise<HackathonsResponse> {
  const repo = process.env.NEXT_PUBLIC_GITHUB_REPO
  const branch = process.env.NEXT_PUBLIC_GITHUB_BRANCH ?? "main"
  const remoteUrl = repo
    ? `https://raw.githubusercontent.com/${repo}/${branch}/scraper/output/hackathons.json`
    : null

  let data: HackathonsResponse | null = null

  if (remoteUrl) {
    try {
      const res = await fetch(remoteUrl, { cache: "no-store" })
      if (res.ok) {
        data = (await res.json()) as HackathonsResponse
      }
    } catch (err) {
      console.warn("Failed to fetch remote hackathons data:", err)
    }
  }

  if (!data) {
    try {
      const suffix = bustCache ? `?t=${Date.now()}` : ""
      const res = await fetch(`/data/hackathons.json${suffix}`, {
        cache: bustCache ? "no-store" : "default",
      })
      if (res.ok) {
        data = (await res.json()) as HackathonsResponse
      }
    } catch (err) {
      console.warn("Failed to fetch local hackathons data:", err)
    }
  }

  if (!data) {
    data = { updated_at: null, total: 0, hackathons: [] }
  }

  return data
}

/** Format a date for display, or return null if unavailable. */
export function formatDate(iso: string | null): string | null {
  if (!iso) return null
  try {
    const d = new Date(iso)
    if (isNaN(d.getTime())) return null
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    })
  } catch {
    return null
  }
}

/** Format a start–end date range compactly, or null if unavailable. */
export function formatDateRange(
  startIso: string | null,
  endIso: string | null,
): string | null {
  const start = startIso ? new Date(startIso) : null
  const end = endIso ? new Date(endIso) : null
  const validStart = start && !isNaN(start.getTime()) ? start : null
  const validEnd = end && !isNaN(end.getTime()) ? end : null

  const fmt = (d: Date, withYear: boolean) =>
    d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      ...(withYear ? { year: "numeric" } : {}),
      timeZone: "UTC",
    })

  if (validStart && validEnd) {
    const sameYear = validStart.getUTCFullYear() === validEnd.getUTCFullYear()
    return `${fmt(validStart, !sameYear)} – ${fmt(validEnd, true)}`
  }
  if (validStart) return `From ${fmt(validStart, true)}`
  if (validEnd) return `Until ${fmt(validEnd, true)}`
  return null
}

/** Milliseconds remaining until the start date. */
export function msUntil(iso: string | null): number | null {
  if (!iso) return null
  try {
    const d = new Date(iso)
    if (isNaN(d.getTime())) return null
    return d.getTime() - Date.now()
  } catch {
    return null
  }
}

/** Format a countdown from milliseconds. */
export function formatCountdown(ms: number | null): string {
  if (ms === null) return "—"
  if (ms < 0) return "Ended"
  const totalSeconds = Math.floor(ms / 1000)
  if (totalSeconds <= 0) return "Started"

  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)

  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

/** Returns a countdown CSS class based on time remaining. */
export function countdownClass(ms: number | null): string {
  if (ms === null) return "countdown countdown-ended"
  if (ms < 0) return "countdown countdown-ended"
  if (ms < 7 * 24 * 60 * 60 * 1000) return "countdown countdown-soon"
  return "countdown countdown-live"
}

/** Extract institute name from title/location for display. */
export function extractInstitute(h: Hackathon): string {
  if (h.institute) return h.institute
  const m = h.title.match(/IIT\s+\w+|BITS\s+\w+|IIIT\s+\w+|NIT\s+\w+/i)
  return m ? m[0] : h.location || ""
}

/** Apply filters to the list of hackathons. */
export function filterHackathons(
  list: Hackathon[],
  filters: { theme: string; mode: string; search: string },
): Hackathon[] {
  return list.filter((h) => {
    if (filters.theme && filters.theme !== "All" && h.theme !== filters.theme) return false
    if (filters.mode && filters.mode !== "All" && h.mode !== filters.mode) return false
    if (filters.search) {
      const q = filters.search.toLowerCase()
      const haystack = `${h.title} ${h.location} ${h.institute} ${h.source}`.toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })
}
