// Zebra crossings shared by people and traffic. Walkers ask to cross, approaching cars stop at the
// line, walkers go, and cars then get a guaranteed turn so neither side can starve the other.
import { CROSSWALKS } from './layout'

type Phase = 'cars' | 'request' | 'walk'

export class Crossings {
  private phase: Phase[] = CROSSWALKS.map(() => 'cars')
  private t: number[] = CROSSWALKS.map(() => 9)
  private waiting: number[] = CROSSWALKS.map(() => 0)
  private crossing: number[] = CROSSWALKS.map(() => 0)

  /** Call before the crowd reports in. */
  beginFrame() {
    this.waiting.fill(0)
    this.crossing.fill(0)
  }

  reportWaiting(i: number) {
    this.waiting[i]++
  }

  reportCrossing(i: number) {
    this.crossing[i]++
  }

  /** May someone step off the kerb right now? */
  canStart(i: number): boolean {
    return this.phase[i] === 'walk' && this.t[i] < 4
  }

  /** Must cars hold at the line? */
  holdsCars(i: number): boolean {
    return this.phase[i] !== 'cars'
  }

  update(dt: number, carsClear: (i: number) => boolean) {
    for (let i = 0; i < this.phase.length; i++) {
      this.t[i] += dt
      const p = this.phase[i]
      if (p === 'cars') {
        if (this.waiting[i] > 0 && this.t[i] > 6) this.go(i, 'request')
      } else if (p === 'request') {
        if (this.waiting[i] === 0 && this.crossing[i] === 0) this.go(i, 'cars')
        else if (carsClear(i)) this.go(i, 'walk')
      } else if (
        this.crossing[i] === 0 &&
        (this.t[i] > 4.2 || (this.t[i] > 1 && this.waiting[i] === 0))
      ) {
        this.go(i, 'cars')
      }
    }
  }

  private go(i: number, p: Phase) {
    this.phase[i] = p
    this.t[i] = 0
  }
}
