// Phones open on the static site; the 3D campus is one tap away. These functions are serialised
// into the page head so the decision is made before anything heavy is requested, which means each
// must be self-contained (no imports, no outer variables).

/** Marks a link as a deliberate request for 3D. */
export const ENTER_3D = '/?enter=3d'

export const enter3d = (station?: string) =>
  station && station !== 'about' ? `${ENTER_3D}&station=${station}` : ENTER_3D

export interface DeviceSignals {
  /** The primary pointer is a finger */
  coarse: boolean
  /** Shorter screen edge in CSS pixels, whichever way the device is held */
  shortSide: number
  /** Browser-reported mobile hint, when available */
  uaMobile: boolean
}

export function readDeviceSignals(): DeviceSignals {
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  return {
    coarse: window.matchMedia('(pointer: coarse)').matches,
    shortSide: Math.min(
      window.screen.width || window.innerWidth,
      window.screen.height || window.innerHeight,
    ),
    uaMobile: nav.userAgentData?.mobile === true,
  }
}

/** A phone, in either orientation. Tablets and touch laptops are not phones. */
export function isPhone(d: DeviceSignals): boolean {
  return d.shortSide < 600 && (d.coarse || d.uaMobile)
}

/** Where a phone landing on `/` should go instead, or null to stay. */
export function phoneEntryTarget(
  search: string,
  phone: boolean,
): string | null {
  if (!phone) return null
  const q = new URLSearchParams(search)
  if (q.get('enter') === '3d') return null
  const mode = (q.get('mode') || '').toLowerCase()
  if (mode === 'editorial' || mode === '2d' || mode === 'reader') return null
  const station = (q.get('station') || q.get('view') || '').toLowerCase()
  const pages: Record<string, string> = {
    software: '/projects',
    projects: '/projects',
    mechanical: '/projects',
    foundry: '/projects',
    highlights: '/projects',
    featured: '/projects',
    academics: '/academics',
    education: '/academics',
    blog: '/blog',
  }
  return pages[station] || '/home'
}

/** Inline script for the head of `/`. */
export function phoneEntryScript(): string {
  return `(function(){try{var t=(${phoneEntryTarget.toString()})(location.search,(${isPhone.toString()})((${readDeviceSignals.toString()})()));if(t)location.replace(t)}catch(e){}})()`
}
