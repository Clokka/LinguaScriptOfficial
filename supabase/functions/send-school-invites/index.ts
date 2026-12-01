// Emails the class invite links a teacher has just made.
// Called from /teacher/students after bulk_invite_students. Only school staff may use it.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // 1. Who is calling? Their login token must be sent by the app.
  const auth = req.headers.get('Authorization') ?? ''
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: userData, error: userErr } = await userClient.auth.getUser()
  if (userErr || !userData.user) return json({ error: 'Please log in again' }, 401)

  let body: { school_id?: string; group_name?: string; emails?: string[] }
  try { body = await req.json() } catch { return json({ error: 'Bad request' }, 400) }
  const schoolId = body.school_id
  const groupName = (body.group_name || 'your class').slice(0, 80)
  const emails = (body.emails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean).slice(0, 100)
  if (!schoolId || emails.length === 0) return json({ sent: 0 })

  // 2. Only staff of that school may send.
  const admin = createClient(url, serviceKey)
  const { data: isStaff } = await admin.rpc('is_school_staff', { _school_id: schoolId, _user_id: userData.user.id })
  if (!isStaff) return json({ error: 'not_authorized' }, 403)

  // 3. Find the pending invites for these emails.
  const { data: invites, error: invErr } = await admin
    .from('school_invites').select('id,email,token')
    .eq('school_id', schoolId).eq('status', 'pending').in('email', emails)
  if (invErr) return json({ error: invErr.message }, 500)

  // 4. Send one email per invite through the existing email sender.
  let sent = 0
  const failed: string[] = []
  for (const inv of invites ?? []) {
    const res = await fetch(`${url}/functions/v1/send-transactional-email`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        templateName: 'school-invite',
        recipientEmail: inv.email,
        idempotencyKey: `school-invite-${inv.id}`,
        templateData: { groupName, inviteUrl: `https://linguascript.co.uk/auth?invite=${inv.token}` },
      }),
    })
    if (res.ok) sent++; else failed.push(inv.email)
  }
  return json({ sent, failed })
})
