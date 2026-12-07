"use client"

import { useState } from "react"
import { HackathonTable } from "@/components/HackathonTable"
import { AppliedTracker } from "@/components/AppliedTracker"

export default function Home() {
  const [activeTab, setActiveTab] = useState<"hackathons" | "applied">("hackathons")

  return (
    <div className="min-h-screen bg-white text-black">
      {/* Classic Codeforces header bar */}
      <header className="cf-header">
        <div className="cf-header-inner">
          <a
            href="#"
            className="cf-logo"
            onClick={(e) => {
              e.preventDefault()
              setActiveTab("hackathons")
            }}
          >
            PickMe
          </a>
          <nav className="cf-header-nav">
            <button
              onClick={() => setActiveTab("hackathons")}
              className={activeTab === "hackathons" ? "active" : ""}
            >
              Hackathons
            </button>
            <button
              onClick={() => setActiveTab("applied")}
              className={activeTab === "applied" ? "active" : ""}
            >
              My Applications
            </button>
          </nav>
        </div>
      </header>

      <main className="cf-main">
        <div className="cf-content">
          <div className="cf-box">
            <div className="cf-box-header">
              <span className="arrows">&rarr;</span>
              {activeTab === "hackathons" ? "Open Hackathons" : "My Applications"}
            </div>
            <div className="cf-box-content pad0">
              {activeTab === "hackathons" ? <HackathonTable /> : <AppliedTracker />}
            </div>
          </div>
        </div>

        <div className="cf-sidebar">
          <div className="cf-box">
            <div className="cf-box-header">
              <span className="arrows">&rarr;</span>About
            </div>
            <div className="cf-box-content cf-info">
              <p style={{ margin: 0 }}>
                A Codeforces-style hackathon lister. Find AI, IoT, embedded
                and open-to-all hackathons, then register on the official page.
              </p>
              <p style={{ marginTop: 8 }}>
                <strong>Themes:</strong> AI, IoT, Embedded, Open to All<br />
                <strong>Modes:</strong> Online, Offline, Hybrid<br />
                <strong>Sources:</strong> Devpost, Devfolio, MLH
              </p>
              <p style={{ marginTop: 8 }}>
                <strong>How to use:</strong>
              </p>
              <ul>
                <li>Use the filters to narrow the list</li>
                <li>Click <strong>Register &rarr;</strong> to open the official page</li>
                <li>Click <strong>Track</strong> to mark a hackathon as applied</li>
                <li>See your tracked list in <strong>My Applications</strong></li>
              </ul>
            </div>
          </div>

          <div className="cf-box">
            <div className="cf-box-header">
              <span className="arrows">&rarr;</span>Data
            </div>
            <div className="cf-box-content cf-info">
              <p style={{ margin: 0 }}>
                Refreshed daily via GitHub Actions. Use the <strong>Refresh</strong>{" "}
                button in the filter bar to reload the list.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="cf-footer">
        PickMe &mdash; Codeforces-inspired hackathon lister &middot; Applications
        are stored locally in your browser
      </footer>
    </div>
  )
}
