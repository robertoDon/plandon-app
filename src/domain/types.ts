import type { ISODate } from './dates'

// One row type per table. Field names equal the DB column names (snake_case).

export type Severity = 'high' | 'medium' | 'low'
export type Front = string // 'Gestão' | 'Vendas' | 'Marketing' (taken from the sheet)

/** A module of the proposal by modules (12/2026): the unit the Terral contracts. Several can be active at once. */
export type ModuleStatus = 'proposed' | 'contracted' | 'active' | 'paused' | 'done'
export interface Module {
  code: string // M01..M22
  name: string
  objective: string
  outcome: string // what the module delivers
  terral_puts: string | null // what the Terral puts in
  precondition: string | null // a start condition that is not another module
  block: number // 1..3, the proposal's blocks
  block_name: string
  level: number | null
  weeks: number
  status: ModuleStatus
  starts_on: ISODate | null
  preview_on: ISODate | null
  due_on: ISODate | null
  sort: number
  /** The Sala task that is this module (its steps are the PlanDon tasks). */
  sala_task_id?: number | null
}

/** from_code feeds to_code ('feeds'), or to_code can only start after from_code ('requires'). */
export interface ModuleLink {
  id: string
  from_code: string
  to_code: string
  kind: 'feeds' | 'requires'
}

export interface Person {
  id: string // lowercased first name: david | lucas | beto
  name: string
  net_capacity_h: number | null
  reserved_h: number // hours that fill the agenda without being blocks (travel to on-site days)
  daily_cap_h: number
  weekly_cap_h: number
}

export interface Deliverable {
  code: string
  name: string
  front: Front
  origin: 'escopo2' | 'instrumento' | 'modulo'
  built_date: ISODate | null // planned "Construído" date from the sheet
  in_use_start: ISODate | null
  in_use_end: ISODate | null
  in_use_text: string | null // original sheet text, always kept
  in_use_confirmed: boolean
  built_at: ISODate | null // set by Don in the app
  in_use_at: ISODate | null // set by Don in the app
  target_ritual: string | null
  terral_owner: string | null // a position, never a Don person
  published_flag: string | null
  sort: number
  /** The module this row belongs to; null = the plan before the modules. Absent in old fixtures. */
  module_code?: string | null
}

// One task = one distinct (code, description) of the Prioridades rows typed "Tarefa" / "Tarefa com a Terral".
// The same task is often split across people; the blocks carry the real person.
// person_id here is the primary owner (most hours in the sheet).
export type TaskKind = 'task' | 'with_terral'
export type TaskStatus = 'not_started' | 'in_progress' | 'done'
export interface Task {
  id: string
  sort: number
  due: ISODate | null
  kind: TaskKind
  front: Front
  code: string
  description: string
  person_id: string | null
  status: TaskStatus
  module_code?: string | null
}

export interface Block {
  id: string
  date: ISODate
  week: string // S01..S27
  type: string // Tarefa, Tarefa com a Terral, Rito, Preparação de decisão, Decisão da diretoria, Bloco presencial, ...
  front: Front
  code: string | null
  description: string
  person_id: string | null // null for Diretoria Terral rows
  hours: number
  due: ISODate | null
  task_id: string | null
  done: boolean
  done_at: string | null
  module_code?: string | null
}

export interface Ritual {
  id: string
  name: string
  cadence: string
  first_date: ISODate | null
  last_date: ISODate | null
  sort: number
  module_code?: string | null
}

export interface RitualOccurrence {
  id: string
  ritual_id: string
  date: ISODate
  week: string
}

export type DecisionStatus = 'pending' | 'decided'
export interface Decision {
  code: string // D01..D15
  title: string
  date: ISODate | null
  prepared_on: ISODate | null
  status: DecisionStatus
  outcome: string | null
  decided_by: string | null
  decided_at: ISODate | null
  module_code?: string | null
}

export interface ToSchedule {
  id: string // "<deliverable code>-<n>"
  code: string
  what: string
  window_start: ISODate | null
  window_end: ISODate | null
  window_text: string | null
  confirmed_date: ISODate | null
}

export interface ToSchedulePlan {
  to_schedule_id: string
  person_id: string | null
  hours: number
  distributed: boolean
}

export type OpenItemKind = 'pendencia' | 'divergencia'
export interface OpenItem {
  code: string // P-xx | X-xx
  kind: OpenItemKind
  text: string
  owner_public: string
  due: ISODate | null
  due_text: string | null // original text when it is not an exact date
  effect: string | null
  status: 'open' | 'resolved'
  visible_to_terral: boolean
  module_code?: string | null
}

export interface OpenItemInternal {
  code: string
  owner_raw: string
}

export interface Goal {
  id: string
  sort: number
  level: string
  position: string
  metric: string
  baseline: string | null
  state: string
  target: string | null
  module_code?: string | null
}

export interface Traceability {
  id: string
  annex_tab: string
  field: string
  col: string
  n: number
  deliverable_code: string | null
  task_description: string
  filled_by: string
}

export interface Dependency {
  id: string
  from_kind: 'deliverable' | 'decision' | 'open_item' | 'to_schedule'
  from_ref: string
  to_code: string
  suggested: boolean
}

export interface ManualRisk {
  id: string
  title: string
  severity: Severity
  links: string[]
  person_id: string | null
  status: 'open' | 'closed'
  note: string | null
  created_by: string | null
  module_code?: string | null
}

export interface Comment {
  id: string
  entity_kind: string
  entity_ref: string
  author_role: 'don' | 'terral'
  author_name: string // set by the server: the Terral author's display name, or "Equipe Don"
  body: string
  visible_to_terral: boolean
  created_at: string
  /** Don-only embed (select '*, comment_author(author_id)'); absent for Terral. */
  comment_author?: { author_id: string } | null
}

export interface Evidence {
  id: string
  entity_kind: string
  entity_ref: string
  storage_path: string
  file_name: string
  uploader_role: 'don' | 'terral'
  uploader_name: string // set by the server, as Comment.author_name
  visible_to_terral: boolean
  created_at: string
  /** Don-only embed (select '*, evidence_uploader(uploader_id)'); absent for Terral. */
  evidence_uploader?: { uploader_id: string } | null
}

/** Don-only: who wrote a comment (Terral never reads author ids). */
export interface CommentAuthor {
  comment_id: string
  author_id: string
}

/** Don-only: who uploaded an evidence file. */
export interface EvidenceUploader {
  evidence_id: string
  uploader_id: string
}

export interface HistoryRow {
  id: number
  table_name: string
  row_ref: string
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  old: unknown
  new: unknown
  user_id: string | null
  at: string
}

export interface Profile {
  id: string
  display_name: string
  role: 'don' | 'terral' | null
  status: 'pending' | 'approved' | 'blocked'
  person_id: string | null
  must_change_password: boolean
  /** Sign-up e-mail and time, copied from auth.users (0010). Read only by the user and by Don. */
  email?: string | null
  created_at?: string
}

export interface PlanData {
  modules: Module[]
  module_links: ModuleLink[]
  people: Person[]
  deliverables: Deliverable[]
  tasks: Task[]
  blocks: Block[]
  rituals: Ritual[]
  ritual_occurrences: RitualOccurrence[]
  decisions: Decision[]
  to_schedule: ToSchedule[]
  to_schedule_plan: ToSchedulePlan[]
  open_items: OpenItem[]
  open_items_internal: OpenItemInternal[]
  goals: Goal[]
  traceability: Traceability[]
  dependencies: Dependency[]
  manual_risks: ManualRisk[]
  comments: Comment[]
  evidence: Evidence[]
}

/** PlanData key -> Postgres table name (singular). */
export const TABLE_OF: Record<keyof PlanData, string> = {
  modules: 'module',
  module_links: 'module_link',
  people: 'person',
  deliverables: 'deliverable',
  tasks: 'task',
  blocks: 'block',
  rituals: 'ritual',
  ritual_occurrences: 'ritual_occurrence',
  decisions: 'decision',
  to_schedule: 'to_schedule',
  to_schedule_plan: 'to_schedule_plan',
  open_items: 'open_item',
  open_items_internal: 'open_item_internal',
  goals: 'goal',
  traceability: 'traceability',
  dependencies: 'dependency',
  manual_risks: 'manual_risk',
  comments: 'comment',
  evidence: 'evidence',
}
