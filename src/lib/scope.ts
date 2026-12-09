import { useSyncExternalStore } from 'react'

// Which modules the app shows, per browser: the codes picked in the module picker, or null for the default
// (the active modules). Kept in localStorage; a browser without it (private mode, a test) keeps it in memory.

const KEY = 'plandon.scope'
let saved: string[] | null = read()
const subs = new Set<() => void>()

function read(): string[] | null {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null')
    return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : null
  } catch {
    return null
  }
}

/** Sets the saved scope (null = back to the active modules) and tells every reader. */
export function setScope(next: string[] | null) {
  saved = next?.length ? next : null
  try {
    if (saved) globalThis.localStorage?.setItem(KEY, JSON.stringify(saved))
    else globalThis.localStorage?.removeItem(KEY)
  } catch {
    // storage unavailable: memory only
  }
  subs.forEach((f) => f())
}

const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const getScope = () => saved

/** The saved scope choice (null = the active modules). */
export const useSavedScope = () => useSyncExternalStore(subscribe, getScope, getScope)
