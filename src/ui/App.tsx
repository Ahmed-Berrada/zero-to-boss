import { useEffect, useState } from 'react'
import { APP_NAME } from '../config'
import { useSaveError } from '../state/store'
import { BossPage } from './Boss'
import { BookIcon, ChartIcon, CrownIcon, PathIcon } from './bits'
import { Home } from './Home'
import { Progres } from './Progres'
import { Savoir } from './Savoir'
import { Session } from './Session'
import { SkillPage } from './SkillPage'

const TABS = [['', 'Parcours', PathIcon], ['boss', 'Boss', CrownIcon], ['savoir', 'Savoir', BookIcon], ['progres', 'Progrès', ChartIcon]] as const

function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/')
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => { setRoute(read()); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return route
}

export function App() {
  const [page = '', id] = useRoute()
  const saveError = useSaveError()
  if (page === 'seance') return <Session key={id} skillId={id} onExit={() => { location.hash = '#/' }} />
  return (
    <div className="shell">
      <header className="side"><a href="#/" className="brand">{APP_NAME}</a>
        <nav aria-label="Principale">{TABS.map(([path, name, Icon]) => <a key={path} href={`#/${path}`} aria-current={page === path || (path === '' && page === 'etape') ? 'page' : undefined}><Icon />{name}</a>)}</nav></header>
      <div className="content">
        {saveError && <p className="alert" role="alert">Ton navigateur refuse d’enregistrer. Ta progression sera perdue à la fermeture : quitte la navigation privée ou libère de l’espace.</p>}
        {page === 'etape' && id ? <SkillPage id={id} /> : page === 'boss' ? <BossPage /> : page === 'savoir' ? <Savoir /> : page === 'progres' ? <Progres /> : <Home />}
      </div>
    </div>
  )
}
