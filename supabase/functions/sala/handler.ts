// Pure request handler for `sala`: The Sala's room integration posts task events here (signed), and they become
// PlanDon tasks through apply_sala_event (0017). No Deno or npm imports, so Vitest runs it with fake deps.

export interface Deps {
  /** The integration's key in The Sala (X-Sala-Assinatura = sha256=HMAC-SHA256(body, key)). Empty refuses everything. */
  secret: string
  /** When set, only this Sala room is accepted. */
  roomId?: string
  now(): number
  /** Applies the event; returns what was done, or an error message. */
  apply(payload: unknown): Promise<{ result?: string; error?: string }>
}

/** Older than this, a signed event is refused (the body carries `em`, the moment the Sala sent it). */
export const MAX_AGE_MS = 15 * 60 * 1000
const MAX_BODY = 64 * 1024

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

/** sha256=<hex> of HMAC-SHA256 over the raw body, compared in constant time. */
export async function validSignature(body: string, header: string | null, secret: string): Promise<boolean> {
  if (!secret || !header?.startsWith('sha256=')) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const want = hex(await crypto.subtle.sign('HMAC', key, enc.encode(body)))
  const got = header.slice('sha256='.length).toLowerCase()
  if (got.length !== want.length) return false
  let diff = 0
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i)
  return diff === 0
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
  if (!deps.secret) return json(503, { error: 'not_configured' })
  const body = await req.text()
  if (body.length > MAX_BODY) return json(413, { error: 'too_large' })
  if (!(await validSignature(body, req.headers.get('x-sala-assinatura'), deps.secret))) return json(401, { error: 'bad_signature' })

  let payload: { evento?: unknown; em?: unknown; sala?: { id?: unknown } }
  try {
    payload = JSON.parse(body)
  } catch {
    return json(400, { error: 'bad_json' })
  }
  const sentAt = typeof payload.em === 'string' ? Date.parse(payload.em) : NaN
  if (!Number.isFinite(sentAt) || Math.abs(deps.now() - sentAt) > MAX_AGE_MS) return json(401, { error: 'stale' })
  if (deps.roomId && payload.sala?.id !== deps.roomId) return json(403, { error: 'other_room' })

  const r = await deps.apply(payload)
  if (r.error) {
    console.error('apply_sala_event:', r.error)
    return json(500, { error: 'apply_failed' })
  }
  return json(200, { ok: true, result: r.result ?? null })
}
