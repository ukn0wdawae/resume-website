import { describe, expect, it } from 'vitest'
import {
  enter3d,
  ENTER_3D,
  isPhone,
  phoneEntryScript,
  phoneEntryTarget,
} from '@/lib/phone-entry'
import LITE from '@/world/lite-manifest.json'

describe('Phone landing', () => {
  it('recognises phones in either orientation, but not tablets or touch laptops', () => {
    const touch = { coarse: true, uaMobile: false }
    expect(isPhone({ ...touch, shortSide: 390 })).toBe(true)
    // On its side the short edge is the same
    expect(isPhone({ ...touch, shortSide: Math.min(844, 390) })).toBe(true)
    expect(isPhone({ ...touch, shortSide: 820 })).toBe(false)
    expect(isPhone({ coarse: false, uaMobile: false, shortSide: 1080 })).toBe(
      false,
    )
    // A narrow desktop window is still a desktop
    expect(isPhone({ coarse: false, uaMobile: false, shortSide: 500 })).toBe(
      false,
    )
  })

  it('sends phones to the static page that matches the link', () => {
    const go = (q: string) => phoneEntryTarget(q, true)
    expect(go('')).toBe('/home')
    expect(go('?station=about')).toBe('/home')
    expect(go('?station=software')).toBe('/projects')
    expect(go('?station=mechanical')).toBe('/projects')
    expect(go('?station=highlights')).toBe('/projects')
    expect(go('?station=academics')).toBe('/academics')
    expect(go('?view=blog')).toBe('/blog')
    expect(go('?station=unknown')).toBe('/home')
  })

  it('never redirects a deliberate request for 3D, the editorial view, or a desktop', () => {
    expect(phoneEntryTarget(ENTER_3D.slice(1), true)).toBeNull()
    expect(phoneEntryTarget(enter3d('software').slice(1), true)).toBeNull()
    expect(phoneEntryTarget('?mode=editorial', true)).toBeNull()
    expect(phoneEntryTarget('', false)).toBeNull()
    expect(phoneEntryTarget('?station=software', false)).toBeNull()
  })

  it('serialises to a script that runs on its own', () => {
    const run = (short: number, coarse: boolean, search: string) => {
      let went = ''
      const location = { search, replace: (u: string) => (went = u) }
      const win = {
        matchMedia: () => ({ matches: coarse }),
        screen: { width: short, height: short * 2 },
        innerWidth: short,
        innerHeight: short * 2,
      }
      new Function('window', 'location', 'navigator', phoneEntryScript())(
        win,
        location,
        {},
      )
      return went
    }
    expect(run(390, true, '')).toBe('/home')
    expect(run(390, true, '?enter=3d')).toBe('')
    expect(run(1080, false, '')).toBe('')
  })

  it('keeps the phone asset pack under 8 MB', () => {
    const kb = Object.values(LITE as Record<string, number>).reduce(
      (a, b) => a + b,
      0,
    )
    expect(kb).toBeLessThan(8 * 1024)
    expect(Object.keys(LITE)).toContain('people/player')
  })
})
