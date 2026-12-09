// The Sala -> PlanDon. The room's integration in The Sala points here; its key is the secret SALA_WEBHOOK_SECRET.
// SALA_ROOM_ID (optional) pins the room. The service-role key stays here (Supabase injects it).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handle } from './handler.ts'

// New-style projects inject SUPABASE_SECRET_KEYS ({"default": "sb_secret_..."}); older ones only the legacy key.
const secretKey = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

Deno.serve((req) =>
  handle(req, {
    secret: Deno.env.get('SALA_WEBHOOK_SECRET') ?? '',
    roomId: Deno.env.get('SALA_ROOM_ID') || undefined,
    now: () => Date.now(),
    apply: async (p) => {
      const { data, error } = await admin.rpc('apply_sala_event', { p })
      return error ? { error: error.message } : { result: data as string }
    },
  }),
)
