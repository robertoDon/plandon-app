import { useState } from 'react'
import { useNavigate } from 'react-router'
import { fmtHours } from '../../domain/dates'
import type { Module } from '../../domain/types'
import { usePlanData, type DonData } from '../../lib/data'
import { setScope } from '../../lib/scope'
import { DonPage } from '../../don/Page'
import { ModuleForm } from '../../don/ModuleForm'
import { ModuleCatalog } from '../../shared/ModuleCatalog'

/** What a module holds in the plan: deliverables, open tasks, hours done of planned. */
function Numbers({ m, d }: { m: Module; d: DonData }) {
  const mine = <T extends { module_code?: string | null }>(rows: T[]) => rows.filter((r) => r.module_code === m.code)
  const blocks = mine(d.blocks)
  const planned = blocks.reduce((s, b) => s + b.hours, 0)
  const done = blocks.filter((b) => b.done).reduce((s, b) => s + b.hours, 0)
  return (
    <dl className="mod-nums">
      <div><dt>Entregas</dt><dd>{mine(d.deliverables).length}</dd></div>
      <div><dt>Tarefas abertas</dt><dd>{mine(d.tasks).filter((t) => t.status !== 'done').length}</dd></div>
      <div><dt>Horas feitas</dt><dd>{planned ? `${fmtHours(done).slice(0, -2)}/${fmtHours(planned)}` : '0 h'}</dd></div>
    </dl>
  )
}

function Extra({ m, d, close }: { m: Module; d: DonData; close: () => void }) {
  const [editing, setEditing] = useState(false)
  const navigate = useNavigate()
  return (
    <>
      <Numbers m={m} d={d} />
      {editing ? (
        <ModuleForm module={m} modules={d.modules} links={d.module_links} onDone={() => setEditing(false)} />
      ) : (
        <div className="mod-actions">
          <button type="button" className="dbtn primary small" onClick={() => {
            setScope([m.code])
            close()
            navigate('/don/entregas')
          }}>Abrir só este módulo</button>
          <button type="button" className="dbtn small" onClick={() => setEditing(true)}>Mudar situação e datas</button>
        </div>
      )}
    </>
  )
}

/** Don: the 22 modules, what is running, how they connect; status and dates are set here. */
export default function Modulos() {
  const state = usePlanData({ all: true })
  return (
    <DonPage eyebrow="Plano" title="Módulos" state={state}
      sub={(d) => {
        const active = d.modules.filter((m) => m.status === 'active').length
        return `${d.modules.length} módulos na proposta · ${active} em andamento. O app mostra os em andamento; troque no seletor do topo.`
      }}>
      {(d) => <ModuleCatalog modules={d.modules} links={d.module_links} extra={(m, close) => <Extra m={m} d={d} close={close} />} />}
    </DonPage>
  )
}
