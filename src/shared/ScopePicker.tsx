import { useState } from 'react'
import { useSession } from '../auth/useSession'
import { ALL, LEGACY, resolveScope, scopeLabel, STATUS } from '../domain/modules'
import type { Module, ModuleStatus } from '../domain/types'
import { usePlanData, useTerralData } from '../lib/data'
import { setScope, useSavedScope } from '../lib/scope'
import { Pill, Sheet } from '../ui'
import '../don/forms.css'
import './modules.css'

function Group({ title, list, picked, toggle }: { title: string; list: Module[]; picked: Set<string>; toggle: (c: string) => void }) {
  return (
    <fieldset className="scope-group">
      <legend>{title}</legend>
      {list.map((m) => (
        <label key={m.code} className="scope-row">
          <input type="checkbox" checked={picked.has(m.code)} onChange={() => toggle(m.code)} />
          <span className="scope-code">{m.code}</span>
          <span className="scope-name">{m.name}</span>
        </label>
      ))}
    </fieldset>
  )
}

const GROUPS: ModuleStatus[] = ['active', 'contracted', 'paused', 'done', 'proposed']

/** The whole catalog, whatever the scope: Don reads it from the plan, Terral from its own reads. */
function useCatalog(): Module[] {
  const { profile } = useSession()
  const don = usePlanData({ all: true })
  const terral = useTerralData({ all: true })
  return (profile?.role === 'don' ? don.data?.modules : terral.data?.modules) ?? []
}

/**
 * Top-bar chip: which modules the app shows. By default the active ones; a pick is kept in this browser.
 * Hidden while there is no module catalog (an old database).
 */
export function ScopePicker() {
  const { profile } = useSession()
  const modules = useCatalog()
  const saved = useSavedScope()
  const [open, setOpen] = useState(false)
  if (!modules.length) return null

  const scope = resolveScope(saved, modules)
  const label = scopeLabel(scope, modules)
  const picked = new Set(scope ?? [...modules.map((m) => m.code), LEGACY])
  const isDefault = !saved
  const toggle = (code: string) => {
    const next = new Set(picked)
    if (next.has(code)) next.delete(code)
    else next.add(code)
    // nothing picked reads as "back to the default" rather than an empty app
    setScope(next.size ? [...next] : null)
  }
  // Terral sees the modules that exist for it; the proposed ones are Don's to plan.
  const shown = profile?.role === 'don' ? modules : modules.filter((m) => m.status !== 'proposed')
  const groups = GROUPS.map((s) => ({ status: s, list: shown.filter((m) => m.status === s) }))
    .filter((g) => g.list.length)

  return (
    <>
      <button type="button" className="scope-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        aria-label={`Módulos na tela: ${label}`} title="Escolher os módulos que o app mostra">
        <span className="scope-dot" aria-hidden="true" />
        <span className="scope-label">{label}</span>
        <span className="scope-chev" aria-hidden="true">▾</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Módulos na tela">
        <p className="scope-hint">
          O app mostra as entregas, tarefas, decisões e pendências dos módulos marcados.
          {isDefault ? ' Agora: os módulos em andamento.' : ''}
        </p>
        {groups.filter((g) => g.status !== 'proposed').map((g) => <Group key={g.status} title={STATUS[g.status].label} list={g.list} picked={picked} toggle={toggle} />)}
        <fieldset className="scope-group">
          <legend>Antes dos módulos</legend>
          <label className="scope-row">
            <input type="checkbox" checked={picked.has(LEGACY)} onChange={() => toggle(LEGACY)} />
            <span className="scope-code" aria-hidden="true">·</span>
            <span className="scope-name">Plano anterior, por frentes</span>
          </label>
        </fieldset>
        <div className="scope-actions">
          <button type="button" className="dbtn small" disabled={isDefault} onClick={() => setScope(null)}>Só os em andamento</button>
          <button type="button" className="dbtn small" disabled={!scope} onClick={() => setScope([ALL])}>Tudo</button>
        </div>
        {isDefault && <p className="scope-foot"><Pill tone="ok">Padrão</Pill> Um módulo novo em andamento entra na tela sozinho.</p>}
        {groups.filter((g) => g.status === 'proposed').map((g) => <Group key={g.status} title="Propostos" list={g.list} picked={picked} toggle={toggle} />)}
      </Sheet>
    </>
  )
}
