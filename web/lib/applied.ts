import type { Hackathon } from "./hackathons"

export const APPLIED_IDS_KEY = "pickme_applied_hackathons"
export const APPLIED_DATA_KEY = "pickme_applied_data"

export type AppliedMap = Record<string, Hackathon>

export interface AppliedState {
  ids: Set<string>
  data: AppliedMap
}

/**
 * Read the applied list from localStorage.
 *
 * `pickme_applied_hackathons` holds the IDs (the original storage format) and
 * `pickme_applied_data` holds full snapshots, so applications survive after a
 * hackathon drops out of the live feed.
 */
export function readApplied(): AppliedState {
  const ids = new Set<string>()
  const data: AppliedMap = {}
  if (typeof window === "undefined") return { ids, data }

  try {
    const raw = localStorage.getItem(APPLIED_IDS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === "string") ids.add(id)
        }
      }
    }
  } catch {
    /* ignore corrupt storage */
  }

  try {
    const raw = localStorage.getItem(APPLIED_DATA_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [id, hackathon] of Object.entries(parsed)) {
          if (hackathon && typeof hackathon === "object") {
            data[id] = hackathon as Hackathon
            ids.add(id)
          }
        }
      }
    }
  } catch {
    /* ignore corrupt storage */
  }

  return { ids, data }
}

export function writeApplied(state: AppliedState): void {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(APPLIED_IDS_KEY, JSON.stringify([...state.ids]))
    localStorage.setItem(APPLIED_DATA_KEY, JSON.stringify(state.data))
  } catch {
    /* storage may be full/blocked */
  }
}

export function toggleApplied(
  state: AppliedState,
  hackathon: Hackathon,
): AppliedState {
  const ids = new Set(state.ids)
  const data = { ...state.data }
  if (ids.has(hackathon.id)) {
    ids.delete(hackathon.id)
    delete data[hackathon.id]
  } else {
    ids.add(hackathon.id)
    data[hackathon.id] = hackathon
  }
  return { ids, data }
}

export function removeApplied(state: AppliedState, id: string): AppliedState {
  const ids = new Set(state.ids)
  const data = { ...state.data }
  ids.delete(id)
  delete data[id]
  return { ids, data }
}
