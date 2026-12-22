/** Dependency-free character rig: damped springs, a jump with gravity, and a loop that sleeps when nothing moves. */
export class Spring {
  v = 0
  x: number
  target: number
  private k: number
  private c: number
  constructor(x: number, k = 170, c = 14) { this.x = this.target = x; this.k = k; this.c = c }
  step(dt: number) { this.v += (-this.k * (this.x - this.target) - this.c * this.v) * dt; this.x += this.v * dt }
  get still() { return Math.abs(this.x - this.target) < 0.004 && Math.abs(this.v) < 0.02 }
  settle() { this.x = this.target; this.v = 0 }
}

/** armL and armR in degrees from hanging down; look from -1 to 1; hops played when the pose starts. */
export interface Pose { armL: number; armR: number; tilt: number; lookX: number; lookY: number; hops: number; wave?: boolean; no?: boolean }

export interface Frame { lookX: number; lookY: number; tilt: number; squash: number; y: number; armL: number; armR: number; lag: number; turn: number }

const GRAVITY = 1500
const STEP = 1 / 120

export class Rig {
  private s = {
    lookX: new Spring(0, 120, 15), lookY: new Spring(0, 120, 15), tilt: new Spring(0, 140, 9), squash: new Spring(0, 420, 15),
    armL: new Spring(0, 150, 10), armR: new Spring(0, 150, 10), lag: new Spring(0, 90, 6), turn: new Spring(0, 60, 11), rise: new Spring(0, 150, 13),
  }
  private jump = 0
  private vy = 0
  private hops = 0
  private pose: Pose
  private waveUntil = 0
  private raf = 0
  private last = 0
  private draw: (f: Frame) => void
  private still: boolean

  constructor(pose: Pose, draw: (f: Frame) => void, still: boolean) {
    this.pose = pose; this.draw = draw; this.still = still
    this.aim(pose)
    if (still) Object.values(this.s).forEach((s) => s.settle())
    this.render()
  }

  private aim(p: Pose) { Object.assign(this.s.armL, { target: p.armL }); this.s.armR.target = p.armR; this.s.tilt.target = p.tilt; this.look(0, 0) }

  /** Direction of the gaze, added to the one of the pose. */
  look(x: number, y: number) {
    this.s.lookX.target = Math.max(-1, Math.min(1, this.pose.lookX + x))
    this.s.lookY.target = Math.max(-1, Math.min(1, this.pose.lookY + y))
    this.wake()
  }
  setPose(p: Pose) {
    this.pose = p; this.aim(p)
    if (this.still) { Object.values(this.s).forEach((s) => s.settle()); return this.render() }
    this.hops = p.hops
    if (p.hops) this.hop()
    if (p.no) this.s.lookX.v = 16
    if (p.wave) this.waveUntil = performance.now() + 1600
    this.wake()
  }
  hop(strength = 1) { if (this.still) return; this.s.squash.v -= 3; this.vy = -330 * strength; this.jump = Math.min(this.jump, -0.01); this.wake() }
  spin() { if (this.still) return; this.s.turn.target += 360; this.hop(1.15) }
  /** Comes up from below, for example out of a hole. */
  enter(from = 170) { if (this.still) return; this.s.rise.x = from; this.render(); this.wake() }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0 }

  wake() {
    if (this.raf || this.still) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    let left = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const waving = now < this.waveUntil
    this.s.armR.target = this.pose.armR + (waving ? Math.sin(now / 85) * 24 : 0)
    for (; left > 0; left -= STEP) this.step(STEP)
    this.render()
    const calm = !waving && this.jump === 0 && this.vy === 0 && Object.values(this.s).every((s) => s.still)
    this.raf = calm ? 0 : requestAnimationFrame(this.tick)
  }

  private step(dt: number) {
    if (this.jump < 0 || this.vy) {
      this.vy += GRAVITY * dt
      this.jump += this.vy * dt
      if (this.jump >= 0) { // landing: the speed becomes squash
        this.s.squash.v += this.vy * 0.0135
        this.jump = 0; this.vy = 0
        if (--this.hops > 0) this.hop(0.8)
      }
    }
    this.s.lag.target = this.s.tilt.x + this.s.lookX.v * 1.2 // hair, hats, antennas: late on purpose
    Object.values(this.s).forEach((s) => s.step(dt))
  }

  private render() {
    const s = this.s
    this.draw({ lookX: s.lookX.x, lookY: s.lookY.x, tilt: s.tilt.x + s.lookX.x * 4, squash: Math.max(-0.25, Math.min(0.25, s.squash.x)),
      y: this.jump + s.rise.x, armL: s.armL.x, armR: s.armR.x, lag: s.lag.x - s.tilt.x + this.vy * 0.012, turn: s.turn.x })
  }
}
