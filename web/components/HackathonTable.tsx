"use client"

import { useEffect, useState, useCallback } from "react"
import {
  Hackathon,
  INITIAL_DATA,
  fetchHackathons,
  filterHackathons,
} from "@/lib/hackathons"
import {
  AppliedState,
  readApplied,
  toggleApplied,
  writeApplied,
} from "@/lib/applied"
import { FilterBar, DEFAULT_FILTERS, type FilterState } from "./FilterBar"
import { HackathonRow } from "./HackathonRow"

export function HackathonTable() {
  const [hackathons, setHackathons] = useState<Hackathon[]>(INITIAL_DATA.hackathons)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS)
  const [applied, setApplied] = useState<AppliedState>({
    ids: new Set(),
    data: {},
  })
  const [storageLoaded, setStorageLoaded] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<string>(INITIAL_DATA.updated_at || "")

  useEffect(() => {
    setApplied(readApplied())
    setStorageLoaded(true)
  }, [])

  useEffect(() => {
    if (storageLoaded) writeApplied(applied)
  }, [applied, storageLoaded])

  // Backfill snapshots for IDs saved by an older version of the app.
  useEffect(() => {
    if (!storageLoaded) return
    setApplied((prev) => {
      let changed = false
      const data = { ...prev.data }
      for (const id of prev.ids) {
        if (!data[id]) {
          const match = hackathons.find((h) => h.id === id)
          if (match) {
            data[id] = match
            changed = true
          }
        }
      }
      return changed ? { ...prev, data } : prev
    })
  }, [hackathons, storageLoaded])

  const load = useCallback(async (bustCache = false) => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchHackathons(bustCache)
      setHackathons(data.hackathons)
      setUpdatedAt(data.updated_at || "")
      if (data.hackathons.length === 0) {
        setError("No hackathon data found. Run the scraper and click Refresh.")
      }
    } catch (err) {
      console.error(err)
      setError("Failed to load hackathons. Try the Refresh button.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const onToggleApplied = useCallback((hackathon: Hackathon) => {
    setApplied((prev) => toggleApplied(prev, hackathon))
  }, [])

  const filtered = filterHackathons(hackathons, filters)

  if (error) {
    return (
      <div className="cf-box-content cf-loading cf-error">
        {error}
        <br />
        <button type="button" className="cf-btn primary" style={{ marginTop: 8 }} onClick={() => load(true)}>
          Retry
        </button>
      </div>
    )
  }

  return (
    <div>
      <FilterBar
        filters={filters}
        onChange={setFilters}
        onRefresh={() => load(true)}
        loading={loading}
        shown={filtered.length}
        total={hackathons.length}
      />

      {loading && hackathons.length === 0 ? (
        <div className="cf-loading">Loading hackathons…</div>
      ) : filtered.length === 0 ? (
        <div className="cf-empty">
          No hackathons match your filters.
          <br />
          <button
            type="button"
            className="cf-btn"
            style={{ marginTop: 8 }}
            onClick={() => setFilters(DEFAULT_FILTERS)}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div style={{ overflowX: "auto" }}>
            <table className="cf-datatable">
              <thead>
                <tr>
                  <th style={{ width: 26, textAlign: "center" }}>#</th>
                  <th>Hackathon</th>
                  <th style={{ width: 70 }}>Theme</th>
                  <th style={{ width: 64 }}>Mode</th>
                  <th style={{ width: 112 }}>Location</th>
                  <th style={{ width: 142 }}>Dates</th>
                  <th style={{ width: 82, textAlign: "right" }}>Countdown</th>
                  <th style={{ width: 74, textAlign: "center" }}>Track</th>
                  <th style={{ width: 80, textAlign: "center" }}>Register</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((h, i) => (
                  <HackathonRow
                    key={h.id}
                    hackathon={h}
                    appliedIds={applied.ids}
                    onToggleApplied={onToggleApplied}
                    index={i}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {updatedAt && (
            <div style={{ padding: "6px 8px", fontSize: 11, color: "#888" }}>
              Data updated:{" "}
              {new Date(updatedAt).toLocaleString("en-US", { timeZone: "UTC" })} UTC
            </div>
          )}
        </>
      )}
    </div>
  )
}
