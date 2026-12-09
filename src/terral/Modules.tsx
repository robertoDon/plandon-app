import { useNavigate } from 'react-router'
import { setScope } from '../lib/scope'
import { ModuleCatalog } from '../shared/ModuleCatalog'
import { TerralPage, useTerralCtx } from './Page'

/** Módulos: the proposal by modules, what is running and how the modules connect. Read only. */
export function Modules() {
  const { base } = useTerralCtx()
  const navigate = useNavigate()
  return (
    <TerralPage eyebrow="Projeto" title="Módulos"
      sub={(d) => {
        const active = d.modules.filter((m) => m.status === 'active').length
        return `${d.modules.length} módulos na proposta · ${active} em andamento.`
      }}>
      {(d) => (
        <ModuleCatalog modules={d.modules} links={d.module_links}
          extra={(m, close) => m.status !== 'proposed' && (
            <div className="mod-actions">
              <button type="button" className="dbtn primary small" onClick={() => {
                setScope([m.code])
                close()
                navigate(`${base}/entregas`)
              }}>Ver as entregas deste módulo</button>
            </div>
          )} />
      )}
    </TerralPage>
  )
}
