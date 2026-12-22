export type Mood = 'idle' | 'happy' | 'think' | 'listen' | 'cheer'

const EYES: Record<Mood, React.ReactNode> = {
  idle: <g className="blink"><rect x="45" y="50" width="9" height="17" rx="4.5" /><rect x="66" y="50" width="9" height="17" rx="4.5" /></g>,
  happy: <g className="stroke"><path d="M43 61q6-10 12 0M65 61q6-10 12 0" /></g>,
  think: <g><rect x="48" y="50" width="9" height="13" rx="4.5" /><rect x="69" y="50" width="9" height="13" rx="4.5" /><path className="stroke" d="M45 43q6-4 11-2M68 38q6-3 11 1" /></g>,
  listen: <g className="blink"><circle cx="49.5" cy="57" r="6.5" /><circle cx="70.5" cy="57" r="6.5" /></g>,
  cheer: <g className="stroke"><path d="M43 59q6-11 12 0M65 59q6-11 12 0" /></g>,
}
const MOUTH: Record<Mood, React.ReactNode> = {
  idle: <path className="stroke" d="M54 77q6 5 12 0" />,
  happy: <path className="stroke" d="M51 73q9 10 18 0" />,
  think: <path className="stroke" d="M55 78q8 1 12-4" />,
  listen: <circle cx="60" cy="77" r="3.5" />,
  cheer: <path d="M50 71h20q-1 13-10 13t-10-13z" />,
}
const ARMS: Record<Mood, string> = {
  idle: 'M19 74Q8 82 12 95M101 74q11 8 7 21',
  happy: 'M19 74Q6 80 9 93M101 72q14-3 14-17',
  think: 'M19 74Q8 82 12 95M101 78q8 12-13 12',
  listen: 'M19 74Q8 82 12 95M101 74q14-6 5-22',
  cheer: 'M20 62Q5 53 6 36M100 62q15-9 14-26',
}

/** Zéro: a "0" whose hole is a small screen. The crown is earned by beating a boss alone. Always decorative. */
export function Mascot({ mood = 'idle', crown, className = '' }: { mood?: Mood; crown?: boolean; className?: string }) {
  return (
    <svg className={`mascot ${className}`} data-mood={mood} viewBox="-2 -16 124 162" aria-hidden="true">
      <ellipse className="mascot-shadow" cx="60" cy="139" rx="33" ry="5" />
      <g className="mascot-body">
        <path className="mascot-limb" d="M46 116v18h-7M74 116v18h7" />
        <path className="mascot-limb" d={ARMS[mood]} />
        <ellipse cx="60" cy="68" rx="44" ry="55" fill="#ffc400" />
        <path d="M17.5 82a44 55 0 0 0 85 0 47 47 0 0 1-85 0z" fill="#e0a300" />
        <path d="M30 40q6-13 17-18" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="6" strokeLinecap="round" />
        <ellipse cx="60" cy="64" rx="28" ry="35" fill="#121417" />
        <g className="mascot-face">{EYES[mood]}{MOUTH[mood]}</g>
        {crown && <path className="mascot-crown" d="M36 18 32-8l16 11L60-12 72 3 88-8l-4 26q-24-8-48 0z" />}
      </g>
    </svg>
  )
}

export function Says({ mood, crown, children }: { mood?: Mood; crown?: boolean; children: React.ReactNode }) {
  return <div className="says"><Mascot mood={mood} crown={crown} /><p className="bubble">{children}</p></div>
}
