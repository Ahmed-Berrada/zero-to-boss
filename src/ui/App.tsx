import { useEffect, useState } from 'react'
import { APP_NAME } from '../config'
import { useSaveError } from '../state/store'
import { BossPage } from './Boss'
import { Plan } from './Plan'
import { Progres } from './Progres'
import { Savoir } from './Savoir'
import { Session } from './Session'
import { StationPage } from './Station'

const TABS = [['', 'Plan'], ['boss', 'Boss'], ['savoir', 'Savoir'], ['progres', 'Progrès']] as const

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
    <>
      <header className="masthead"><a href="#/" className="name-plate">{APP_NAME}</a>
        <nav aria-label="Principale">{TABS.map(([path, name]) => <a key={path} href={`#/${path}`} aria-current={page === path || (path === '' && page === 'station') ? 'page' : undefined}>{name}</a>)}</nav></header>
      {saveError && <p className="banner" role="alert">Ton navigateur refuse d’enregistrer. Ta progression sera perdue à la fermeture : quitte la navigation privée ou libère de l’espace.</p>}
      {page === 'station' && id ? <StationPage id={id} /> : page === 'boss' ? <BossPage /> : page === 'savoir' ? <Savoir /> : page === 'progres' ? <Progres /> : <Plan />}
    </>
  )
}
