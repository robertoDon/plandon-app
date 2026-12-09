// @vitest-environment node
// `sala`: The Sala's signed task events. The signature is checked against what Postgres' hmac() gives for the exact
// body pg_net sends (jsonb::text), so a change on either side shows up here.
import { describe, expect, it } from 'vitest'
import { handle, MAX_AGE_MS, validSignature, type Deps } from '../supabase/functions/sala/handler'

const KEY = 'chave-de-teste'
const ROOM = '54b6310a-907e-49f9-aaa6-eb04a1117017'
// As The Sala sends it: jsonb::text, keys in jsonb order, microseconds in `em`.
const BODY =
  '{"em": "2026-12-09T18:00:00.123456+00:00", "sala": {"id": "54b6310a-907e-49f9-aaa6-eb04a1117017"}, "dados": {"pai": 401, "tarefa": 406, "titulo": "Cruzar o universo"}, "evento": "tarefa_mudou"}'
// select encode(extensions.hmac(<BODY>, 'chave-de-teste', 'sha256'), 'hex')
const PG_SIG = 'sha256=b8594947f594b7f42c3c977b00effe753810a612207ecd217caf92aade68a406'
const SENT = Date.parse('2026-12-09T18:00:00.123456+00:00')

function fake(over: Partial<Deps> = {}) {
  const applied: unknown[] = []
  const deps: Deps = {
    secret: KEY,
    roomId: ROOM,
    now: () => SENT + 2000,
    apply: async (p) => (applied.push(p), { result: 'atualizada' }),
    ...over,
  }
  return { deps, applied }
}
const req = (body = BODY, sig: string | null = PG_SIG, method = 'POST') =>
  new Request('http://x/sala', { method, body: method === 'GET' ? undefined : body, headers: sig ? { 'X-Sala-Assinatura': sig } : {} })

describe('sala webhook', () => {
  it('matches the signature Postgres computes for the same body', async () => {
    expect(await validSignature(BODY, PG_SIG, KEY)).toBe(true)
    expect(await validSignature(BODY, PG_SIG.toUpperCase().replace('SHA256=', 'sha256='), KEY)).toBe(true)
    expect(await validSignature(BODY + ' ', PG_SIG, KEY)).toBe(false)
    expect(await validSignature(BODY, PG_SIG, 'outra')).toBe(false)
    expect(await validSignature(BODY, null, KEY)).toBe(false)
    expect(await validSignature(BODY, PG_SIG, '')).toBe(false)
  })

  it('applies a signed, fresh event from the room and says what it did', async () => {
    const { deps, applied } = fake()
    const res = await handle(req(), deps)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, result: 'atualizada' })
    expect(applied).toEqual([JSON.parse(BODY)])
  })

  it('refuses what it cannot trust, without applying anything', async () => {
    const cases: [Request, Partial<Deps>, number][] = [
      [req(BODY, null), {}, 401],
      [req(BODY, 'sha256=' + '0'.repeat(64)), {}, 401],
      [req(BODY.replace('406', '407'), PG_SIG), {}, 401], // body changed after signing
      [req(), { now: () => SENT + MAX_AGE_MS + 1 }, 401], // stale
      [req(), { roomId: 'outra-sala' }, 403],
      [req(), { secret: '' }, 503],
      [req(BODY, PG_SIG, 'GET'), {}, 405],
    ]
    for (const [r, over, status] of cases) {
      const { deps, applied } = fake(over)
      expect((await handle(r, deps)).status).toBe(status)
      expect(applied).toEqual([])
    }
  })

  it('a failing apply is a 500 (the Sala logs the status), and no room pin accepts any room', async () => {
    const { deps } = fake({ apply: async () => ({ error: 'boom' }) })
    expect((await handle(req(), deps)).status).toBe(500)
    const open = fake({ roomId: undefined })
    expect((await handle(req(), open.deps)).status).toBe(200)
  })
})
