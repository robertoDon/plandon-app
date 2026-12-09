import { useState, type ReactNode } from 'react'
import { fmtDate } from '../domain/dates'
import { linksOf, STATUS } from '../domain/modules'
import type { Module, ModuleLink } from '../domain/types'
import { Card, Pill, Sheet } from '../ui'
import './modules.css'

const weeks = (n: number) => `${n} ${n === 1 ? 'semana' : 'semanas'}`

/** "M02 Leitura de carteira, M03 …" as buttons that open the linked module. */
function Codes({ codes, byCode, open }: { codes: string[]; byCode: Map<string, Module>; open: (c: string) => void }) {
  return (
    <span className="mod-codes">
      {codes.map((c) => (
        <button key={c} type="button" className="mod-code-btn" onClick={() => open(c)} title={byCode.get(c)?.name}>
          <b>{c}</b> {byCode.get(c)?.name}
        </button>
      ))}
    </span>
  )
}

/** The dates a module has (start, early reading, delivery), as one line. */
export function moduleDates(m: Module): string {
  return [
    m.starts_on && `Início ${fmtDate(m.starts_on)}`,
    m.preview_on && `leitura antecipada ${fmtDate(m.preview_on)}`,
    m.due_on && `entrega ${fmtDate(m.due_on)}`,
  ].filter(Boolean).join(' · ')
}

/**
 * The 22 modules of the proposal: the ones running first (with what they wait for and what they feed), then the
 * catalog by block. A module opens in a sheet with its objective, delivery, what the Terral puts in and its links.
 * `extra` adds the role's part to the sheet (Don: numbers and the edit form; Terral: a link to its deliverables).
 */
export function ModuleCatalog({ modules, links, extra }: {
  modules: Module[]; links: ModuleLink[]; extra?: (m: Module, close: () => void) => ReactNode
}) {
  const [code, setCode] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const byCode = new Map(modules.map((m) => [m.code, m]))
  const show = (c: string) => {
    setCode(c)
    setOpen(true)
  }
  const sorted = [...modules].sort((a, b) => a.sort - b.sort)
  const running = sorted.filter((m) => m.status === 'active' || m.status === 'paused')
  const blocks = [...new Map(sorted.map((m) => [m.block, m.block_name])).entries()]
  const cur = code ? byCode.get(code) : undefined
  const l = cur ? linksOf(cur.code, links) : null

  if (!modules.length) return <Card><p className="mod-empty">Os módulos aparecem aqui assim que o catálogo for carregado.</p></Card>

  return (
    <>
      {running.length > 0 && (
        <Card title={running.length === 1 ? 'Em andamento' : `Em andamento (${running.length})`}>
          <ul className="mod-now" aria-label="Módulos em andamento">
            {running.map((m) => {
              const ml = linksOf(m.code, links)
              const waits = [...ml.requires, ...ml.fedBy.filter((c) => !ml.requires.includes(c))]
              return (
                <li key={m.code}>
                  <button type="button" className="mod-now-btn" onClick={() => show(m.code)}>
                    <span className="mod-now-hd">
                      <span className="mod-code">{m.code}</span>
                      <b>{m.name}</b>
                      <Pill tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Pill>
                    </span>
                    <span className="mod-now-out">{m.outcome}</span>
                    <span className="mod-now-meta">{moduleDates(m) || weeks(m.weeks)}</span>
                    {(waits.length > 0 || ml.feeds.length > 0) && (
                      <span className="mod-flow" aria-label="Ligações">
                        {waits.length > 0 && <span>Recebe de {waits.join(', ')}</span>}
                        {ml.feeds.length > 0 && <span>Alimenta {ml.feeds.join(', ')}</span>}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {blocks.map(([block, name]) => {
        const list = sorted.filter((m) => m.block === block)
        return (
          <Card key={block} title={`Bloco ${block} · ${name}`}>
            <ul className="mod-list" aria-label={`Bloco ${block}`}>
              {list.map((m) => {
                const ml = linksOf(m.code, links)
                return (
                  <li key={m.code}>
                    <button type="button" className={`mod-row${m.status === 'active' ? ' is-active' : ''}`} onClick={() => show(m.code)}>
                      <span className="mod-code">{m.code}</span>
                      <span className="mod-main">
                        <span className="t">{m.name}</span>
                        <span className="d">
                          {weeks(m.weeks)}
                          {ml.requires.length > 0 && ` · depois de ${ml.requires.join(', ')}`}
                          {ml.feeds.length > 0 && ` · alimenta ${ml.feeds.join(', ')}`}
                        </span>
                      </span>
                      <Pill tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Pill>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Card>
        )
      })}

      <Sheet open={open} onClose={() => setOpen(false)} onClosed={() => setCode(null)} title={cur ? `${cur.code} · ${cur.name}` : 'Módulo'}>
        {cur && l && (
          <div className="mod-detail">
            <div className="mod-detail-hd">
              <Pill tone={STATUS[cur.status].tone}>{STATUS[cur.status].label}</Pill>
              <span>{weeks(cur.weeks)} · Bloco {cur.block}, {cur.block_name}</span>
            </div>
            {moduleDates(cur) && <p className="mod-dates">{moduleDates(cur)}</p>}
            <dl className="mod-dl">
              <dt>Objetivo</dt><dd>{cur.objective}</dd>
              <dt>Entrega</dt><dd>{cur.outcome}</dd>
              {cur.terral_puts && (<><dt>A Terral põe</dt><dd>{cur.terral_puts}</dd></>)}
              {(l.requires.length > 0 || cur.precondition) && (
                <>
                  <dt>Começa depois de</dt>
                  <dd>
                    {l.requires.length > 0 && <Codes codes={l.requires} byCode={byCode} open={show} />}
                    {cur.precondition && <span className="mod-pre">{cur.precondition}</span>}
                  </dd>
                </>
              )}
              {l.fedBy.length > 0 && (<><dt>Recebe de</dt><dd><Codes codes={l.fedBy} byCode={byCode} open={show} /></dd></>)}
              {l.feeds.length > 0 && (<><dt>Alimenta</dt><dd><Codes codes={l.feeds} byCode={byCode} open={show} /></dd></>)}
              {l.requiredBy.length > 0 && (<><dt>Libera</dt><dd><Codes codes={l.requiredBy} byCode={byCode} open={show} /></dd></>)}
            </dl>
            {extra?.(cur, () => setOpen(false))}
          </div>
        )}
      </Sheet>
    </>
  )
}
