import { TABLE_OF, type Module, type ModuleLink, type ModuleStatus, type PlanData } from './types'

// The project by modules (proposal of 12/2026). Every plan row belongs to one module (module_code); the app shows
// the modules in scope. By default the scope is the active modules: one today (M04), several when more run at once.

/** Scope key for the rows of the plan before the modules (module_code null). */
export const LEGACY = 'anterior'
/** Saved scope meaning "every module and the plan before". */
export const ALL = '*'

/** The plan tables whose rows carry module_code. */
export const MODULE_KEYS = ['deliverables', 'tasks', 'blocks', 'rituals', 'decisions', 'open_items', 'goals', 'manual_risks'] as const
export const MODULE_TABLES: ReadonlySet<string> = new Set(MODULE_KEYS.map((k) => TABLE_OF[k]))

/** Label and Pill tone of each status (the text carries the meaning; the tone only repeats it). */
export const STATUS: Record<ModuleStatus, { label: string; tone: 'ok' | 'warn' | 'don' | 'mute' }> = {
  proposed: { label: 'Proposto', tone: 'mute' },
  contracted: { label: 'Contratado', tone: 'don' },
  active: { label: 'Em andamento', tone: 'ok' },
  paused: { label: 'Pausado', tone: 'warn' },
  done: { label: 'Concluído', tone: 'don' },
}
export const STATUS_ORDER: ModuleStatus[] = ['proposed', 'contracted', 'active', 'paused', 'done']

export const activeCodes = (ms: Module[]) => ms.filter((m) => m.status === 'active').map((m) => m.code)

/**
 * The scope to show: module codes (and LEGACY), or null for no filter. A saved choice wins when it still names a
 * known module; otherwise the active modules. No modules at all (an old database), or none active: no filter.
 */
export function resolveScope(saved: readonly string[] | null, modules: Module[]): string[] | null {
  if (!modules.length) return null
  if (saved?.includes(ALL)) return null
  const known = new Set([...modules.map((m) => m.code), LEGACY])
  const kept = (saved ?? []).filter((c) => known.has(c))
  if (kept.length) return kept
  const active = activeCodes(modules)
  return active.length ? active : null
}

/** The one module a new row goes to when the scope names exactly one, else null. */
export const singleModule = (scope: readonly string[] | null) => {
  const ms = (scope ?? []).filter((c) => c !== LEGACY)
  return scope && ms.length === 1 && scope.length === 1 ? ms[0] : null
}

type Row = Record<string, unknown>
type Scopable = Partial<PlanData>

/**
 * The plan seen through a scope. Module rows are kept when their module is in scope; the rows that hang on them
 * (occurrences, schedule items, internal owners, traceability, dependencies, comments, evidence) follow their parent.
 * People, history and the module catalog are never filtered.
 */
export function scopePlan<T extends Scopable>(d: T, scope: readonly string[] | null): T {
  if (!scope) return d
  const want = new Set(scope)
  const inScope = (r: { module_code?: string | null }) => want.has(r.module_code ?? LEGACY)
  const out: Scopable = { ...d }
  for (const k of MODULE_KEYS) if (d[k]) (out as Row)[k] = (d[k] as { module_code?: string | null }[]).filter(inScope)

  const set = <R>(rows: R[] | undefined, key: (r: R) => string) => new Set((rows ?? []).map(key))
  const deliverables = set(out.deliverables, (r) => r.code)
  const rituals = set(out.rituals, (r) => r.id)
  const openItems = set(out.open_items, (r) => r.code)
  if (d.ritual_occurrences) out.ritual_occurrences = d.ritual_occurrences.filter((r) => rituals.has(r.ritual_id))
  if (d.to_schedule) out.to_schedule = d.to_schedule.filter((r) => deliverables.has(r.code))
  const toSchedule = set(out.to_schedule, (r) => r.id)
  if (d.to_schedule_plan) out.to_schedule_plan = d.to_schedule_plan.filter((r) => toSchedule.has(r.to_schedule_id))
  if (d.open_items_internal) out.open_items_internal = d.open_items_internal.filter((r) => openItems.has(r.code))
  if (d.traceability)
    out.traceability = d.traceability.filter((r) => (r.deliverable_code ? deliverables.has(r.deliverable_code) : want.has(LEGACY)))
  if (d.dependencies) out.dependencies = d.dependencies.filter((r) => deliverables.has(r.to_code))

  // comments and evidence follow the entity they sit on; an entity kind the plan does not scope stays
  const entities: Record<string, Set<string>> = {
    deliverable: deliverables,
    decision: set(out.decisions, (r) => r.code),
    open_item: openItems,
    goal: set(out.goals, (r) => r.id),
    to_schedule: toSchedule,
    task: set(out.tasks, (r) => r.id),
    block: set(out.blocks, (r) => r.id),
    ritual: rituals,
    manual_risk: set(out.manual_risks, (r) => r.id),
  }
  const onScope = (r: { entity_kind: string; entity_ref: string }) => !entities[r.entity_kind] || entities[r.entity_kind].has(r.entity_ref)
  if (d.comments) out.comments = d.comments.filter(onScope)
  if (d.evidence) out.evidence = d.evidence.filter(onScope)
  return out as T
}

/**
 * The module of a new row with none: its parent's (a task's deliverable or decision, a block's task, a risk's first
 * linked deliverable), else the one module in scope. null leaves it to the database (the single active module).
 */
export function moduleFor(table: string, row: Row, d: Partial<PlanData> | undefined, scope: readonly string[] | null): string | null {
  const byCode = (code: unknown) =>
    d?.deliverables?.find((x) => x.code === code)?.module_code ?? d?.decisions?.find((x) => x.code === code)?.module_code ?? null
  let m: string | null = null
  if (table === 'task') m = byCode(row.code)
  else if (table === 'block') m = d?.tasks?.find((t) => t.id === row.task_id)?.module_code ?? byCode(row.code)
  else if (table === 'manual_risk') m = (Array.isArray(row.links) ? row.links : []).map(byCode).find(Boolean) ?? null
  return m ?? singleModule(scope)
}

/** Fills module_code on rows written to a module table that do not say it (in place, so the optimistic image has it). */
export function fillModule(table: string, rows: Row | Row[], d: Partial<PlanData> | undefined, scope: readonly string[] | null) {
  if (!MODULE_TABLES.has(table)) return
  for (const r of [rows].flat()) {
    if (r.module_code !== undefined) continue
    const m = moduleFor(table, r, d, scope)
    if (m) r.module_code = m
  }
}

/** The modules a module waits for (requires) and the ones it feeds, as codes. */
export function linksOf(code: string, links: ModuleLink[]) {
  return {
    requires: links.filter((l) => l.kind === 'requires' && l.to_code === code).map((l) => l.from_code),
    requiredBy: links.filter((l) => l.kind === 'requires' && l.from_code === code).map((l) => l.to_code),
    feeds: links.filter((l) => l.kind === 'feeds' && l.from_code === code).map((l) => l.to_code),
    fedBy: links.filter((l) => l.kind === 'feeds' && l.to_code === code).map((l) => l.from_code),
  }
}

/** Modules a module needs (requires) that are not done yet: it cannot start until they are. */
export function blockedBy(code: string, modules: Module[], links: ModuleLink[]): Module[] {
  const req = new Set(linksOf(code, links).requires)
  return modules.filter((m) => req.has(m.code) && m.status !== 'done')
}

/** Short label of a scope for the picker: "M04 · Alvos da Grande SP", "3 módulos", "Tudo". */
export function scopeLabel(scope: readonly string[] | null, modules: Module[]): string {
  if (!scope) return 'Tudo'
  const ms = modules.filter((m) => scope.includes(m.code))
  const legacy = scope.includes(LEGACY)
  if (ms.length === 1 && !legacy) return `${ms[0].code} · ${ms[0].name}`
  if (!ms.length) return legacy ? 'Plano anterior' : 'Nenhum módulo'
  const mods = ms.length === 1 ? ms[0].code : `${ms.length} módulos`
  return legacy ? `${mods} e plano anterior` : mods
}
