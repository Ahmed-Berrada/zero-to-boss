import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Rig, type Frame, type Pose } from './rig'

export type Mood = 'idle' | 'happy' | 'think' | 'listen' | 'cheer'

const POSES: Record<Mood, Pose> = {
  idle: { armL: 0, armR: 0, tilt: 0, lookX: 0, lookY: 0, hops: 0 },
  happy: { armL: 8, armR: -112, tilt: 3, lookX: 0, lookY: 0, hops: 1, wave: true },
  think: { armL: 0, armR: -28, tilt: -6, lookX: 0.35, lookY: -0.45, hops: 0, no: true },
  listen: { armL: 0, armR: -128, tilt: 9, lookX: 0.2, lookY: 0, hops: 0 },
  cheer: { armL: 122, armR: -122, tilt: 0, lookX: 0, lookY: -0.2, hops: 3 },
}

/** Drawn around (0, 0), the middle of the face. */
const FACES: Record<Mood, ReactNode> = {
  idle: <><g className="blink"><rect x="-15" y="-14" width="9" height="17" rx="4.5" /><rect x="6" y="-14" width="9" height="17" rx="4.5" /></g><path className="stroke" d="M-6 13q6 5 12 0" /></>,
  happy: <path className="stroke" d="M-17-3q6-10 12 0M5-3q6-10 12 0M-9 9q9 10 18 0" />,
  think: <><g className="blink"><rect x="-13" y="-12" width="9" height="13" rx="4.5" /><rect x="8" y="-12" width="9" height="13" rx="4.5" /></g><path className="stroke" d="M-16-20q6-4 11-2M7-25q6-3 11 1M-6 13q8 1 12-4" /></>,
  listen: <><g className="blink"><circle cx="-10.5" cy="-7" r="6.5" /><circle cx="10.5" cy="-7" r="6.5" /></g><circle cy="13" r="3.5" /></>,
  cheer: <><path className="stroke" d="M-17-5q6-11 12 0M5-5q6-11 12 0" /><path d="M-10 7h20q-1 13-10 13t-10-13z" /></>,
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Zéro is a "0" whose hole is a small screen; Un is a "1", its companion. The crown is earned by beating a
 * boss alone. Always decorative: the words around say everything. A poke makes them spin.
 */
export function Mascot({ mood = 'idle', kind = 'zero', crown, hole, className = '' }: { mood?: Mood; kind?: 'zero' | 'un'; crown?: boolean; /** Comes up out of a hole. */ hole?: boolean; className?: string }) {
  const id = useId()
  const svg = useRef<SVGSVGElement>(null)
  const rig = useRef<Rig>(null)
  const zero = kind === 'zero'

  useLayoutEffect(() => {
    const root = svg.current!
    const part = (name: string) => root.querySelector(`[data-part=${name}]`)
    const [shadow, body, back, shape, inner, face, shine, hat, armL, armR, legs] = ['shadow', 'body', 'back', 'shape', 'inner', 'face', 'shine', 'hat', 'armL', 'armR', 'legs'].map(part)
    const set = (el: Element | null | undefined, v: string) => el?.setAttribute('transform', v)
    const draw = (f: Frame) => {
      const turn = (f.turn * Math.PI) / 180
      const wide = Math.max(0.1, Math.abs(Math.cos(turn)))
      const edge = Math.sin(turn) * 7
      const facing = Math.cos(turn) > 0
      const x = f.lookX, y = f.lookY
      set(body, `translate(0 ${f.y + (hole ? 12 : 0)}) rotate(${f.tilt} 60 138) translate(60 138) scale(${1 + f.squash} ${1 - f.squash}) translate(-60 -138)`)
      const flip = `translate(60 0) scale(${wide} 1) translate(-60 0)`
      set(back, `translate(${-x * 4.5 - edge} ${1.5 - y * 2}) ${flip}`)
      set(shape, flip)
      set(inner, `translate(${x * 1.5} ${y * 1.5})`)
      set(face, `translate(${60 + x * 7} ${64 + y * 7})`)
      face?.setAttribute('opacity', facing ? '1' : '0')
      set(shine, `translate(${-x * 4} ${-y * 3})`)
      set(hat, `rotate(${f.lag} 60 20)`)
      set(legs, `translate(60 0) scale(${Math.max(0.45, wide)} 1) translate(-60 0)`)
      set(armL, `${flip} rotate(${f.armL} ${zero ? '20 76' : '36 82'})`)
      set(armR, `${flip} rotate(${f.armR} ${zero ? '100 76' : '88 82'})`)
      const high = Math.min(1, Math.max(0, -f.y / 60))
      set(shadow, `translate(60 139) scale(${1 - high * 0.45})`)
    }
    const r = new Rig(POSES[mood], draw, reduced())
    rig.current = r
    if (hole) r.enter()
    return () => { r.stop(); rig.current = null }
    // The mood is followed below.
  }, [hole, kind])

  const first = useRef(true)
  useEffect(() => {
    const t = setTimeout(() => rig.current?.setPose(POSES[mood]), first.current && hole ? 420 : 60)
    first.current = false
    return () => clearTimeout(t)
  }, [mood, hole])

  // The gaze follows the pointer, then wanders when nothing happens.
  useEffect(() => {
    if (reduced()) return
    const root = svg.current!
    let seen = false
    let lastMove = 0
    let timer = 0
    const watcher = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; if (!seen) rig.current?.stop() })
    watcher.observe(root)
    const toward = (e: PointerEvent) => {
      if (!seen) return
      lastMove = Date.now()
      const b = root.getBoundingClientRect()
      rig.current?.look((e.clientX - b.x - b.width / 2) / 320, (e.clientY - b.y - b.height / 2) / 320)
    }
    const wander = () => {
      if (seen && !document.hidden && Date.now() - lastMove > 2500) rig.current?.look(Math.random() < 0.4 ? 0 : Math.random() * 1.6 - 0.8, Math.random() * 0.8 - 0.4)
      timer = window.setTimeout(wander, 1800 + Math.random() * 2600)
    }
    timer = window.setTimeout(wander, 3000)
    addEventListener('pointermove', toward, { passive: true })
    addEventListener('pointerdown', toward, { passive: true })
    return () => { watcher.disconnect(); clearTimeout(timer); removeEventListener('pointermove', toward); removeEventListener('pointerdown', toward) }
  }, [])

  const url = (name: string) => `url(#${id}${name})`
  return (
    <svg ref={svg} className={`mascot ${className}`} data-kind={kind} viewBox="-6 -22 132 172" aria-hidden="true" onClick={() => rig.current?.spin()}>
      <defs>
        <radialGradient id={`${id}body`} cx=".34" cy=".24" r=".85">
          {zero ? <><stop offset="0" stopColor="#ffe891" /><stop offset=".38" stopColor="#ffc400" /><stop offset="1" stopColor="#e39a00" /></>
            : <><stop offset="0" stopColor="#8b95a5" /><stop offset=".45" stopColor="#4f5763" /><stop offset="1" stopColor="#2b3038" /></>}
        </radialGradient>
        <radialGradient id={`${id}screen`} cx=".5" cy=".3" r=".8"><stop offset="0" stopColor="#333943" /><stop offset="1" stopColor="#0b0d0f" /></radialGradient>
        <clipPath id={`${id}clip`}><path d="M-200-400H320V139H107A47 11 0 0 1 13 139H-200z" /></clipPath>
      </defs>
      {hole ? <><ellipse className="hole-rim" cx="60" cy="140" rx="52" ry="13" /><ellipse cx="60" cy="139" rx="47" ry="11" fill="#0b0d0f" /></>
        : <g data-part="shadow"><ellipse className="mascot-shadow" rx="33" ry="5" /></g>}
      <g clipPath={hole ? url('clip') : undefined}>
        <g data-part="body">
          <g className="breathe">
            <g data-part="legs"><path className="mascot-limb" d="M46 116v19h-7M74 116v19h7" /></g>
            {zero ? <>
              <g data-part="armL"><path className="mascot-limb" d="M20 76Q7 85 11 102" /></g>
              <g data-part="armR"><path className="mascot-limb" d="M100 76q13 9 9 26" /></g>
              <g data-part="back"><ellipse cx="60" cy="68" rx="44" ry="55" fill="#b87a00" /></g>
              <g data-part="shape">
                <ellipse cx="60" cy="68" rx="44" ry="55" fill={url('body')} />
                <ellipse cx="60" cy="64" rx="30" ry="37" fill="#a86f00" />
                <g data-part="inner"><ellipse cx="60" cy="65" rx="27.5" ry="34.5" fill={url('screen')} /></g>
                <g data-part="face"><g className="mascot-face">{FACES[mood]}</g></g>
                <g data-part="shine"><path d="M29 42q6-14 18-20" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="6" strokeLinecap="round" /><path d="M78 42q5 6 6 14" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="4" strokeLinecap="round" /></g>
              </g>
            </> : <>
              <g data-part="armL"><path className="mascot-limb" d="M36 82Q22 88 23 101" /></g>
              <g data-part="armR"><path className="mascot-limb" d="M88 82q13 7 11 20" /></g>
              <g data-part="back"><path d={ONE} fill="#15181c" /></g>
              <g data-part="shape">
                <path d={ONE} fill={url('body')} />
                <g data-part="face"><g className="mascot-face" transform="translate(2 -8) scale(.8)">{FACES[mood]}</g></g>
                <g data-part="shine"><path d="M42 30l12-8" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="5" strokeLinecap="round" /></g>
              </g>
            </>}
            {crown && zero && <g data-part="hat"><path className="mascot-crown" d="M36 18 32-8l16 11L60-12 72 3 88-8l-4 26q-24-8-48 0z" /></g>}
          </g>
        </g>
      </g>
    </svg>
  )
}

const ONE = 'M58 13h20a10 10 0 0 1 10 10v90a10 10 0 0 1-10 10H46a10 10 0 0 1-10-10V53l-9 5a8 8 0 0 1-12-7v-9a10 10 0 0 1 5-9l28-17a20 20 0 0 1 10-3z'

export function Says({ mood, crown, children }: { mood?: Mood; crown?: boolean; children: ReactNode }) {
  return <div className="says"><Mascot mood={mood} crown={crown} hole /><p className="bubble">{children}</p></div>
}

/** Zeros and ones thrown in the air, above everything so that no panel cuts them. */
export function Burst({ count = 14 }: { count?: number }) {
  const anchor = useRef<HTMLSpanElement>(null)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (reduced()) return
    const running: Animation[] = []
    const t = setTimeout(() => { // once the panel is in place
      const from = anchor.current!.getBoundingClientRect()
      box.current!.style.translate = `${from.x}px ${from.y}px`
      ;[...box.current!.children].forEach((el, i) => {
        const angle = -Math.PI / 2 + (i / (count - 1) - 0.5) * 2.4
        const speed = 90 + Math.random() * 130
        const x = Math.cos(angle) * speed, y = Math.sin(angle) * speed
        const spin = Math.random() * 720 - 360
        running.push(el.animate([
          { transform: 'translate(0, 0) scale(.3)', opacity: 1, easing: 'cubic-bezier(.1, .7, .4, 1)' },
          { transform: `translate(${x}px, ${y}px) rotate(${spin / 2}deg) scale(1)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.6, 0, .9, .6)' },
          { transform: `translate(${x * 1.5}px, ${y + 260}px) rotate(${spin}deg) scale(.8)`, opacity: 0 },
        ], { duration: 1100 + Math.random() * 500, delay: Math.random() * 90, fill: 'both' }))
      })
    }, 180)
    return () => { clearTimeout(t); running.forEach((a) => a.cancel()) }
  }, [count])
  return <><span className="burst-from" ref={anchor} aria-hidden="true" />{createPortal(
    <span className="sky" aria-hidden="true"><span className="burst" ref={box}>{Array.from({ length: count }, (_, i) => <span key={i}>{i % 2}</span>)}</span></span>, document.body)}</>
}
