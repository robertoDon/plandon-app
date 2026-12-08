import { useState, type FormEvent } from 'react'
import { blockedBy, STATUS, STATUS_ORDER } from '../domain/modules'
import type { Module, ModuleLink, ModuleStatus } from '../domain/types'
import { useMutate } from '../lib/data'
import { Field, FormActions } from './fields'
import { patchRows } from './mutations'

type Write = { update: Record<string, unknown>; match: { code: string } }

/**
 * Don sets a module's status and dates. Status decides what the app shows by default (the active modules); more than
 * one can be active. Activating a module whose prerequisites are not done is allowed, with a note.
 */
export function ModuleForm({ module: m, modules, links, onDone }: { module: Module; modules: Module[]; links: ModuleLink[]; onDone: () => void }) {
  const [status, setStatus] = useState<ModuleStatus>(m.status)
  const [startsOn, setStartsOn] = useState(m.starts_on ?? '')
  const [previewOn, setPreviewOn] = useState(m.preview_on ?? '')
  const [dueOn, setDueOn] = useState(m.due_on ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const write = useMutate<Write>('module', { optimistic: (old, w) => patchRows(old, 'modules', (r) => r.code === w.match.code, w.update) })
  const waiting = blockedBy(m.code, modules, links)
  const starting = (status === 'active' || status === 'contracted') && waiting.length > 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (dueOn && startsOn && dueOn < startsOn) return setError('A entrega vem antes do início.')
    if (previewOn && dueOn && previewOn > dueOn) return setError('A leitura antecipada vem depois da entrega.')
    setError(null)
    setBusy(true)
    try {
      await write.mutateAsync({ update: { status, starts_on: startsOn || null, preview_on: previewOn || null, due_on: dueOn || null }, match: { code: m.code } })
      onDone()
    } catch {
      // useMutate rolled back and showed the toast
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="dform" onSubmit={(e) => void submit(e)} noValidate>
      <div className="dfield">
        <label htmlFor={`st-${m.code}`}>Situação</label>
        <select id={`st-${m.code}`} value={status} onChange={(e) => setStatus(e.target.value as ModuleStatus)}>
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </select>
        {starting && (
          <p className="dfield-hint">
            Começa depois de {waiting.map((w) => `${w.code} (${STATUS[w.status].label.toLowerCase()})`).join(', ')}. Dá para marcar assim mesmo.
          </p>
        )}
        {status === 'active' && m.status !== 'active' && (
          <p className="dfield-hint">Em andamento entra na tela de todo mundo que está no padrão, junto dos outros módulos em andamento.</p>
        )}
      </div>
      <div className="dform-two">
        <Field label="Início" type="date" value={startsOn} onChange={setStartsOn} />
        <Field label="Leitura antecipada" type="date" value={previewOn} onChange={setPreviewOn} />
      </div>
      <Field label="Entrega" type="date" value={dueOn} onChange={setDueOn} />
      <FormActions onCancel={onDone} busy={busy} error={error} />
    </form>
  )
}
