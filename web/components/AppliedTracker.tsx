"use client"

import { useEffect, useState } from "react"
import {
  Hackathon,
  fetchHackathons,
  formatDateRange,
  msUntil,
} from "@/lib/hackathons"
import {
  AppliedState,
  readApplied,
  removeApplied,
  writeApplied,
} from "@/lib/applied"

export function AppliedTracker() {
  const [hackathons, setHackathons] = useState<Hackathon[]>([])
  const [loading, setLoading] = useState(true)
  const [applied, setApplied] = useState<AppliedState>({
    ids: new Set(),
    data: {},
  })
  const [storageLoaded, setStorageLoaded] = useState(false)

  useEffect(() => {
    setApplied(readApplied())
    setStorageLoaded(true)
  }, [])

  useEffect(() => {
    if (storageLoaded) writeApplied(applied)
  }, [applied, storageLoaded])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchHackathons()
      .then((data) => {
        if (!cancelled) setHackathons(data.hackathons)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Prefer fresh data from the feed, fall back to the stored snapshot so
  // applications remain visible after their hackathon leaves the feed.
  const byId = new Map(hackathons.map((h) => [h.id, h]))
  const appliedList = [...applied.ids]
    .map((id) => byId.get(id) ?? applied.data[id])
    .filter((h): h is Hackathon => Boolean(h))

  if (loading && appliedList.length === 0) {
    return <div className="cf-loading">Loading applications…</div>
  }

  if (appliedList.length === 0) {
    return (
      <div className="cf-empty">
        You haven&apos;t tracked any hackathons yet.
        <br />
        <span style={{ fontSize: 12 }}>
          Click <strong>Track</strong> on any hackathon in the main list to add it here.
        </span>
      </div>
    )
  }

  return (
    <div style={{ overflowX: "auto" }}>
      <table className="cf-datatable">
        <thead>
          <tr>
            <th style={{ width: 28, textAlign: "center" }}>#</th>
            <th>Hackathon</th>
            <th style={{ width: 64 }}>Mode</th>
            <th style={{ width: 120 }}>Location</th>
            <th style={{ width: 142 }}>Dates</th>
            <th style={{ width: 84, textAlign: "center" }}>Status</th>
            <th style={{ width: 150, textAlign: "center" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {appliedList.map((h, i) => {
            const deadlineMs = msUntil(h.end || h.start)
            const startMs = msUntil(h.start)
            const ended = deadlineMs !== null && deadlineMs < 0
            const started = startMs !== null && startMs < 0
            const status = ended ? "Ended" : started ? "Open" : "Upcoming"
            return (
              <tr key={h.id}>
                <td style={{ textAlign: "center", color: "#888" }}>{i + 1}</td>
                <td>
                  <a href={h.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: "bold" }}>
                    {h.title}
                  </a>
                </td>
                <td>
                  <span className={`cf-tag mode ${h.mode.toLowerCase()}`}>{h.mode}</span>
                </td>
                <td style={{ color: "#444" }}>
                  {h.institute || h.location || "—"}
                </td>
                <td style={{ whiteSpace: "nowrap", color: "#444" }}>
                  {formatDateRange(h.start, h.end) || "—"}
                </td>
                <td style={{ textAlign: "center" }}>
                  <span
                    className={`cf-countdown ${ended ? "ended" : "live"}`}
                  >
                    {status}
                  </span>
                </td>
                <td style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                  <a
                    href={h.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cf-btn primary"
                  >
                    Open →
                  </a>
                  <button
                    type="button"
                    className="cf-btn"
                    style={{ marginLeft: 4 }}
                    onClick={() => {
                      setApplied((prev) => removeApplied(prev, h.id))
                    }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
