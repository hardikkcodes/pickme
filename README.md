# PickMe — Codeforces-Inspired Hackathon Lister

Repository: <https://github.com/hardikkcodes/pickme>

A full-stack hackathon tracker with a classic Codeforces-style UI. It aggregates
popular hackathons from Devpost, Devfolio and Major League Hacking, shows real
register links, and lets you track which ones you've applied to (stored locally
in your browser).

## Features

- 🏆 **Codeforces-style UI** — dark header bar, blue logo, dense bordered tables, Verdana/Arial type
- 🔗 **Real register links** — every hackathon links to its official page (verified, no 404s)
- 🔍 **Filters** — theme (AI / IoT / Embedded / Open to All), mode (Online / Offline / Hybrid), search
- ⏳ **Deadline countdown** — see which hackathons close soonest
- ✅ **Applied tracker** — mark hackathons as applied; saved to `localStorage`, including events that have already left the live feed
- 🔄 **Daily auto-refresh** — GitHub Actions rescrapes every day at 06:00 UTC
- 🆘 **Manual refresh** — "↻ Refresh" button in the filter bar
- 🌐 **Deploys on Vercel**

## Data Sources

| Source | How it's read | Focus |
|--------|---------------|-------|
| Devpost | `devpost.com/api/hackathons` JSON API | Global online hackathons |
| Devfolio | Embedded `__NEXT_DATA__` on `devfolio.co/hackathons` | India-focused, college/IIT fests |
| MLH | `schema.org` markup on `mlh.io/seasons/*/events` | Student hackathons |

## Architecture

```
pickme/
├── scraper/                       # Python scraper (runs via GitHub Actions)
│   ├── scrape.py
│   ├── requirements.txt
│   └── output/hackathons.json     # Generated daily, committed to the repo
├── web/                           # Next.js 14 app (Vercel root directory)
│   ├── app/
│   │   ├── page.tsx               # Header, tabs, sidebar
│   │   ├── layout.tsx
│   │   └── globals.css            # Codeforces theme
│   ├── components/
│   │   ├── FilterBar.tsx
│   │   ├── HackathonTable.tsx
│   │   ├── HackathonRow.tsx
│   │   └── AppliedTracker.tsx
│   ├── lib/
│   │   ├── hackathons.ts          # Fetching, filters, date helpers
│   │   └── applied.ts             # localStorage applied tracker + snapshots
│   ├── data/hackathons.json       # Bundled snapshot (instant first render)
│   └── public/data/hackathons.json # Runtime fallback served at /data/hackathons.json
├── .github/workflows/daily-scrape.yml
└── README.md
```

## Local Development

### 1. Run the scraper (optional — a snapshot is already committed)

```bash
cd scraper
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
python scrape.py
```

This writes the same data to three places:

- `scraper/output/hackathons.json`
- `web/public/data/hackathons.json`
- `web/data/hackathons.json`

### 2. Run the Next.js app

```bash
cd web
npm install
npm run dev
```

Open <http://localhost:3000>.

The table renders instantly from the bundled snapshot, then fetches the latest
data in the background. The **↻ Refresh** button forces a re-fetch.

## Deploy to Vercel

### Step 1: Get the repository

The project is already published at
<https://github.com/hardikkcodes/pickme>. To work from a fresh clone:

```bash
git clone https://github.com/hardikkcodes/pickme.git
cd pickme
```

### Step 2: Import in Vercel

1. Go to [vercel.com](https://vercel.com) → **Add New Project**
2. Import the `hardikkcodes/pickme` repository
3. **Set Root Directory to `web`** — this is required; `package.json` lives there
4. Framework preset: **Next.js** (auto-detected)
5. Click **Deploy**

No `vercel.json` is needed.

### Step 3: Set environment variables

In Vercel → Project → **Settings → Environment Variables**:

| Variable | Value | Example |
|----------|-------|---------|
| `NEXT_PUBLIC_GITHUB_REPO` | `owner/repo` | `hardikkcodes/pickme` |
| `NEXT_PUBLIC_GITHUB_BRANCH` | Branch with the data | `main` |

These make the browser fetch the daily-updated JSON from
`raw.githubusercontent.com`, so data stays fresh **without redeploying**.
If they are not set, the app still works using the snapshot bundled at build time.

> `NEXT_PUBLIC_*` values are inlined at build time. After adding or changing
> them, trigger one redeploy for the new value to take effect.

### Step 4: Enable the daily GitHub Action

1. Repository → **Settings → Actions → General**
2. Set **Workflow permissions** to **Read and write permissions**
3. The workflow runs daily at 06:00 UTC and can also be triggered manually from
   the **Actions** tab (`Daily Hackathon Scrape` → **Run workflow**)

The action commits the refreshed JSON to all three data locations.

## How It Works

1. **Scraper** (`scraper/scrape.py`) pulls normalized records (title, dates, mode,
   theme, location, participants, prize, real URL) from Devpost's API, Devfolio's
   embedded JSON and MLH's schema.org markup. It keeps only events that have not
   ended, deduplicates, and sorts by the nearest deadline.
2. **GitHub Actions** runs it daily and commits the JSON.
3. **Frontend** renders the Codeforces-style table from the bundled snapshot,
   then fetches the latest JSON from GitHub (or `/data/hackathons.json`).
4. **Applied tracker** stores IDs in `pickme_applied_hackathons` and full
   snapshots in `pickme_applied_data`. Snapshots keep your application history
   visible even after a hackathon drops out of the live feed.

## Customizing

- **Add a source**: write a `scrape_*()` function in `scraper/scrape.py` that
  returns records via `make_record()`, then call it in `main()`.
- **Refresh frequency**: edit the cron in `.github/workflows/daily-scrape.yml`.
- **Styling**: edit `web/app/globals.css` — all `cf-*` classes live there.

## Notes

- The applied tracker is client-side only. Clearing browser data resets it.
- Scraping depends on external site structure; if a source changes its markup,
  that source may return fewer results until the scraper is updated.
- Devfolio hackathons are linked as `https://{slug}.devfolio.co`, which is their
  canonical event page.
- Vercel Hobby has no cron, which is why scraping runs in GitHub Actions.

## License

MIT
