// The project by modules: which rows the scope keeps, which module a new row gets, and how modules connect.
import { describe, expect, it } from 'vitest'
import { ALL, blockedBy, fillModule, LEGACY, linksOf, moduleFor, resolveScope, scopeLabel, scopePlan, singleModule } from '../src/domain/modules'
import type { Module, ModuleLink, PlanData } from '../src/domain/types'
import { realPlan } from './helpers/realPlan'

const mod = (code: string, status: Module['status'], o: Partial<Module> = {}): Module => ({
  code, name: `Módulo ${code}`, objective: '', outcome: '', terral_puts: null, precondition: null, block: 1, block_name: 'Fundação',
  level: 1, weeks: 3, status, starts_on: null, preview_on: null, due_on: null, sort: Number(code.slice(1)), ...o,
})
const MODS = [mod('M02', 'proposed'), mod('M04', 'active'), mod('M13', 'proposed')]
const LINKS: ModuleLink[] = [
  { id: 'a', from_code: 'M04', to_code: 'M13', kind: 'feeds' },
  { id: 'b', from_code: 'M02', to_code: 'M13', kind: 'requires' },
  { id: 'c', from_code: 'M04', to_code: 'M13', kind: 'requires' },
]

/** The real plan (all of it before the modules) plus one M04 deliverable with a task, a block, a decision and a comment. */
function plan(): PlanData {
  const p = realPlan()
  p.modules = MODS
  p.module_links = LINKS
  p.deliverables.push({ ...p.deliverables[0], code: 'M04.2', origin: 'modulo', module_code: 'M04' })
  p.tasks.push({ ...p.tasks[0], id: 'mt', code: 'M04.2', module_code: 'M04' })
  p.blocks.push({ ...p.blocks[0], id: 'mb', code: 'M04.2', task_id: 'mt', module_code: 'M04' })
  p.decisions.push({ ...p.decisions[0], code: 'M04-D1', module_code: 'M04' })
  p.dependencies.push({ id: 'md', from_kind: 'decision', from_ref: 'M04-D1', to_code: 'M04.2', suggested: false })
  p.comments.push(
    { id: 'c1', entity_kind: 'deliverable', entity_ref: 'M04.2', author_role: 'don', author_name: 'Equipe Don', body: 'ok', visible_to_terral: true, created_at: '' },
    { id: 'c2', entity_kind: 'deliverable', entity_ref: '3.1', author_role: 'don', author_name: 'Equipe Don', body: 'ok', visible_to_terral: true, created_at: '' },
  )
  return p
}

describe('resolveScope', () => {
  it('defaults to the active modules, keeps a saved pick that still exists, and filters nothing without a catalog', () => {
    expect(resolveScope(null, MODS)).toEqual(['M04'])
    expect(resolveScope(['M13', 'M99'], MODS)).toEqual(['M13'])
    expect(resolveScope(['M99'], MODS)).toEqual(['M04']) // a module that left the catalog falls back to the default
    expect(resolveScope([LEGACY], MODS)).toEqual([LEGACY])
    expect(resolveScope([ALL], MODS)).toBeNull()
    expect(resolveScope(null, [])).toBeNull()
    expect(resolveScope(null, [mod('M04', 'proposed')])).toBeNull() // nothing active: show everything
  })

  it('several active modules are the default scope together', () => {
    expect(resolveScope(null, [mod('M04', 'active'), mod('M13', 'active'), mod('M02', 'done')])).toEqual(['M04', 'M13'])
  })
})

describe('scopePlan', () => {
  it('M04 keeps its own rows and what hangs on them; the old plan stays out', () => {
    const p = plan()
    const s = scopePlan(p, ['M04'])
    expect(s.deliverables.map((d) => d.code)).toEqual(['M04.2'])
    expect(s.tasks.map((t) => t.id)).toEqual(['mt'])
    expect(s.blocks.map((b) => b.id)).toEqual(['mb'])
    expect(s.decisions.map((d) => d.code)).toEqual(['M04-D1'])
    expect(s.dependencies.map((d) => d.id)).toEqual(['md'])
    expect(s.comments.map((c) => c.id)).toEqual(['c1'])
    expect(s.rituals).toEqual([])
    expect(s.ritual_occurrences).toEqual([])
    expect(s.to_schedule).toEqual([])
    expect(s.traceability).toEqual([])
    expect(s.goals).toEqual([])
    // never filtered
    expect(s.people).toBe(p.people)
    expect(s.modules).toBe(p.modules)
  })

  it('the plan before the modules is the rows with no module', () => {
    const p = plan()
    const s = scopePlan(p, [LEGACY])
    expect(s.deliverables).toHaveLength(19)
    expect(s.tasks).toHaveLength(85)
    expect(s.blocks).toHaveLength(440)
    expect(s.ritual_occurrences).toHaveLength(p.ritual_occurrences.length)
    expect(s.to_schedule_plan).toHaveLength(p.to_schedule_plan.length)
    expect(s.traceability).toHaveLength(p.traceability.length)
    expect(s.comments.map((c) => c.id)).toEqual(['c2'])
  })

  it('no scope is the identity', () => {
    const p = plan()
    expect(scopePlan(p, null)).toBe(p)
  })
})

describe('module of a new row', () => {
  it('follows the parent, else the one module in scope, else the database decides', () => {
    const p = plan()
    expect(moduleFor('task', { code: 'M04.2' }, p, null)).toBe('M04')
    expect(moduleFor('task', { code: 'M04-D1' }, p, null)).toBe('M04')
    expect(moduleFor('block', { task_id: 'mt', code: null }, p, null)).toBe('M04')
    expect(moduleFor('manual_risk', { links: ['3.1', 'M04.2'] }, p, null)).toBe('M04')
    expect(moduleFor('task', { code: 'XX' }, p, ['M13'])).toBe('M13')
    expect(moduleFor('task', { code: 'XX' }, p, ['M04', 'M13'])).toBeNull()
    expect(moduleFor('task', { code: 'XX' }, p, ['M04', LEGACY])).toBeNull()
  })

  it('fills only module tables and never overwrites a module the row already says (null included)', () => {
    const p = plan()
    const rows = [{ code: 'M04.2' }, { code: 'M04.2', module_code: null }, { code: 'M04.2', module_code: 'M13' }]
    fillModule('task', rows, p, null)
    expect(rows.map((r) => (r as { module_code?: string | null }).module_code)).toEqual(['M04', null, 'M13'])
    const c = { entity_kind: 'deliverable', entity_ref: 'M04.2' }
    fillModule('comment', c, p, ['M04'])
    expect(c).not.toHaveProperty('module_code')
  })

  it('singleModule needs exactly one module and nothing else', () => {
    expect(singleModule(['M04'])).toBe('M04')
    expect(singleModule([LEGACY])).toBeNull()
    expect(singleModule(null)).toBeNull()
  })
})

describe('links between modules', () => {
  it('reads both directions of feeds and requires', () => {
    expect(linksOf('M13', LINKS)).toEqual({ requires: ['M02', 'M04'], requiredBy: [], feeds: [], fedBy: ['M04'] })
    expect(linksOf('M04', LINKS)).toEqual({ requires: [], requiredBy: ['M13'], feeds: ['M13'], fedBy: [] })
  })

  it('a module waits for the modules it requires until they are done', () => {
    expect(blockedBy('M13', MODS, LINKS).map((m) => m.code)).toEqual(['M02', 'M04'])
    expect(blockedBy('M13', [mod('M02', 'done'), mod('M04', 'done')], LINKS)).toEqual([])
  })
})

describe('scopeLabel', () => {
  it('names one module, counts several, and says when it is everything', () => {
    expect(scopeLabel(['M04'], MODS)).toBe('M04 · Módulo M04')
    expect(scopeLabel(['M04', 'M13'], MODS)).toBe('2 módulos')
    expect(scopeLabel(['M04', LEGACY], MODS)).toBe('M04 e plano anterior')
    expect(scopeLabel([LEGACY], MODS)).toBe('Plano anterior')
    expect(scopeLabel(null, MODS)).toBe('Tudo')
  })
})

describe('Terral-visible text of the module migrations', () => {
  it('the catalog and the M04 plan pass the text guard (no Don names, no hours)', async () => {
    const { readFileSync } = await import('node:fs')
    const { findForbidden } = await import('../src/domain/textGuard')
    const sql = ['0015_modules.sql', '0016_module_m04.sql'].map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8')).join('\n')
    // every SQL string literal, minus the one that names Don's person row on purpose (Don-only: task and block owner)
    const literals = [...sql.matchAll(/'((?:[^']|'')*)'/g)].map((x) => x[1].replace(/''/g, "'")).filter((t) => t !== 'beto')
    expect(literals.length).toBeGreaterThan(100)
    expect(literals.filter((t) => findForbidden(t).length)).toEqual([])
  })
})

describe('Terral span by module', () => {
  it('with no rituals in view, the span is the dates of the modules the deliverables belong to', async () => {
    const { projectName, projectSpan } = await import('../src/terral/model')
    const m04 = mod('M04', 'active', { name: 'Alvos da Grande SP', starts_on: '2026-12-07', due_on: '2026-12-30' })
    const t = { ritual_occurrences: [], modules: [m04, mod('M13', 'proposed')], deliverables: [] }
    expect(projectSpan(t)).toEqual({ start: '2026-12-07', end: '2026-12-30', weeks: 4 })
    expect(projectName(t)).toBe('M04 · Alvos da Grande SP')
    // the plan before the modules keeps its own calendar and name
    const old = { ritual_occurrences: [{ id: 'o', ritual_id: 'r', date: '2026-10-26', week: 'S01' }, { id: 'p', ritual_id: 'r', date: '2027-04-06', week: 'S24' }], modules: [m04] }
    expect(projectSpan(old).start).toBe('2026-10-26')
    expect(projectName(old)).toBe('Execução da estrutura comercial')
  })
})
