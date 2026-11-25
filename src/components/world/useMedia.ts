import { useEffect, useState } from 'react'

/** Tracks a media query. False during server rendering. */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const m = window.matchMedia(query)
    const sync = () => setOn(m.matches)
    sync()
    m.addEventListener('change', sync)
    return () => m.removeEventListener('change', sync)
  }, [query])
  return on
}

/** Phone-sized in either orientation */
export const COMPACT = '(max-width: 639px), (max-height: 499px)'
/** Too short for stacked panels: a phone on its side */
export const SHORT = '(max-height: 499px)'
export const TOUCH = '(pointer: coarse)'
