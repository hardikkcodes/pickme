"use client"

import { useEffect, useState } from "react"
import {
  formatDateRange,
  formatCountdown,
  extractInstitute,
  msUntil,
} from "@/lib/hackathons"
import { Hackathon } from "@/lib/hackathons"

interface HackathonRowProps {
  hackathon: Hackathon
  appliedIds: Set<string>
  onToggleApplied: (hackathon: Hackathon) => void
  index: number
}

export function HackathonRow({
  hackathon,
  appliedIds,
  onToggleApplied,
  index,
}: HackathonRowProps) {
  const { title, url, source, mode, location, theme, start, end } = hackathon
  const inst = extractInstitute(hackathon)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  // Count down to the deadline (end), falling back to the start date.
  // Computed only after hydration so SSR and client markup match.
  const deadline = end || start
  const ms = mounted ? msUntil(deadline) : null
  const isApplied = appliedIds.has(hackathon.id)

  const themeClass = `cf-tag ${theme.toLowerCase().replace(/\s+/g, "-")}`
  const modeClass = `cf-tag mode ${mode.toLowerCase()}`

  const countdownCls =
    ms === null ? "ended" : ms < 0 ? "ended" : ms < 7 * 86400000 ? "soon" : "live"

  const meta = [
    source,
    hackathon.participants ? `${hackathon.participants} participants` : "",
    hackathon.prizes && hackathon.prizes !== "$0" ? hackathon.prizes : "",
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <tr>
      <td style={{ textAlign: "center", color: "#888" }}>{index + 1}</td>
      <td>
        <span style={{ fontWeight: "bold" }}>{title}</span>
        {meta && (
          <span style={{ color: "#888", fontSize: 11, display: "block" }}>
            {meta}
          </span>
        )}
      </td>
      <td>
        <span className={themeClass}>{theme}</span>
      </td>
      <td>
        <span className={modeClass}>{mode}</span>
      </td>
      <td style={{ color: "#444" }}>{inst || location || "—"}</td>
      <td style={{ whiteSpace: "nowrap", color: "#444" }}>
        {formatDateRange(start, end) || "—"}
      </td>
      <td style={{ textAlign: "right" }}>
        <span className={`cf-countdown ${countdownCls}`}>
          {formatCountdown(ms)}
        </span>
      </td>
      <td style={{ textAlign: "center" }}>
        <button
          type="button"
          onClick={() => onToggleApplied(hackathon)}
          className={`cf-btn ${isApplied ? "applied" : ""}`}
          title={isApplied ? "Mark as not applied" : "Mark as applied"}
        >
          {isApplied ? "✓ Tracked" : "Track"}
        </button>
      </td>
      <td style={{ textAlign: "center" }}>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="cf-btn primary"
        >
          Register →
        </a>
      </td>
    </tr>
  )
}
