"use client"

export type FilterState = { theme: string; mode: string; search: string }

const THEMES = ["All", "AI", "IoT", "Embedded", "Open to All"]
const MODES = ["All", "Online", "Offline", "Hybrid"]

export const DEFAULT_FILTERS: FilterState = { theme: "All", mode: "All", search: "" }

export function FilterBar({
  filters,
  onChange,
  onRefresh,
  loading,
  shown,
  total,
}: {
  filters: FilterState
  onChange: (f: FilterState) => void
  onRefresh: () => void
  loading: boolean
  shown: number
  total: number
}) {
  return (
    <div className="cf-box" style={{ marginBottom: 0, borderLeft: "none", borderRight: "none", borderTop: "none" }}>
      <div className="cf-box-content">
        <div className="cf-filters">
          <span>
            <label htmlFor="theme-filter">Theme:</label>
            <select
              id="theme-filter"
              value={filters.theme}
              onChange={(e) => onChange({ ...filters, theme: e.target.value })}
            >
              {THEMES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </span>

          <span>
            <label htmlFor="mode-filter">Mode:</label>
            <select
              id="mode-filter"
              value={filters.mode}
              onChange={(e) => onChange({ ...filters, mode: e.target.value })}
            >
              {MODES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </span>

          <span>
            <label htmlFor="search-filter">Search:</label>
            <input
              id="search-filter"
              type="text"
              placeholder="title, institute, source…"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
              style={{ width: 190 }}
            />
          </span>

          <button type="button" className="cf-btn" onClick={() => onChange(DEFAULT_FILTERS)}>
            Reset
          </button>

          <button type="button" className="cf-btn primary" onClick={onRefresh} disabled={loading}>
            {loading ? "Refreshing…" : "↻ Refresh"}
          </button>

          <span style={{ marginLeft: "auto", color: "#777", fontSize: 12 }}>
            {shown} of {total} hackathons
          </span>
        </div>
      </div>
    </div>
  )
}
