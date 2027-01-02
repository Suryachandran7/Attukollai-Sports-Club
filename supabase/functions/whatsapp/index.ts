import { createClient } from 'npm:@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL')!
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const whatsappToken = Deno.env.get('WHATSAPP_TOKEN')!
const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')!
const verifyToken = Deno.env.get('WHATSAPP_VERIFY_TOKEN')!
const metaAppSecret = Deno.env.get('WHATSAPP_APP_SECRET') || ''
const adminNumber = (Deno.env.get('WHATSAPP_ADMIN_NUMBER') || '917868927511').replace(/\D/g, '')
const legacyWebhookSecret = Deno.env.get('WHATSAPP_WEBHOOK_SECRET') || ''
const supabase = createClient(supabaseUrl, serviceRoleKey)

type ReplyButton = { id: string; title: string }
type BotReply = { text: string; buttons: ReplyButton[] }
type TeamContact = {
  captain_name?: string
  captain_phone?: string
  players?: string
  pay_method?: string
  pay_ref?: string | null
  paid?: boolean
}
type Team = {
  id: number
  name: string
  year: number
  status: string
  payment_method?: string | null
  payment_status?: string | null
  entry_fee?: number | null
  team_contacts?: TeamContact | TeamContact[] | null
}
type MatchRow = {
  id: number
  year: number
  round: string
  match_no: number
  team_a: number | null
  team_b: number | null
  score_a: number | null
  score_b: number | null
  winner: number | null
  photo_url?: string | null
  team_a_photo_url?: string | null
  team_b_photo_url?: string | null
  a?: { name: string } | null
  b?: { name: string } | null
}
type WhatsAppMessage = {
  from?: string
  type?: string
  text?: { body?: string }
  interactive?: { button_reply?: { id?: string }; list_reply?: { id?: string } }
  image?: { id?: string; caption?: string }
}
type WhatsAppWebhookBody = {
  kind?: string
  team_id?: string | number
  record?: { id?: string | number }
  notification_id?: string | number
  entry?: Array<{ changes?: Array<{ value?: { messages?: WhatsAppMessage[] } }> }>
}
const roundOrder = ['R64', 'R32', 'R16', 'QF', 'SF', '3RD', 'FINAL']

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function sendWhatsApp(to: string, text: string, buttons: ReplyButton[] = []) {
  if (!whatsappToken || !phoneNumberId) throw new Error('WhatsApp credentials are not configured.')
  const message = buttons.length
    ? {
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text },
          action: {
            buttons: buttons.slice(0, 3).map(({ id, title }) => ({
              type: 'reply',
              reply: { id, title: title.slice(0, 20) },
            })),
          },
        },
      }
    : { type: 'text', text: { preview_url: false, body: text } }

  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${whatsappToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, ...message }),
  })
  if (!response.ok) throw new Error(`WhatsApp send failed: ${await response.text()}`)
}

function normalizeCommand(value: string) {
  return value.trim().replace(/[–—]/g, '-').replace(/\s+/g, ' ')
}

function matchCode(round: string, matchNo: number) {
  return `${round}-${matchNo}`
}

function parseMatchCode(value: string) {
  const match = value.trim().match(/^(R64|R32|R16|QF|SF|3RD|FINAL)(?:[\s/-]*([0-9]{1,2}))?$/i)
  if (!match) return null
  const round = match[1].toUpperCase()
  const matchNo = match[2] ? Number(match[2]) : ['3RD', 'FINAL'].includes(round) ? 1 : null
  return matchNo ? { round, matchNo } : null
}

async function currentYear() {
  const { data, error } = await supabase.rpc('tournament_year')
  if (error) throw error
  if (!Number.isInteger(data)) throw new Error('Tournament year is not available.')
  return data as number
}

async function findTeam(teamId: number): Promise<Team | null> {
  const { data, error } = await supabase
    .from('teams')
    .select('id, name, year, status, payment_method, payment_status, entry_fee, team_contacts(captain_name, captain_phone, players, pay_method, pay_ref, paid)')
    .eq('id', teamId)
    .maybeSingle()
  if (error) throw error
  return data
}

function teamContact(team: Team): TeamContact {
  const contacts = Array.isArray(team.team_contacts) ? team.team_contacts : [team.team_contacts]
  return contacts[0] || {}
}

async function sendTeamNotification(teamId: number) {
  const team = await findTeam(teamId)
  if (!team) throw new Error(`Team ${teamId} was not found.`)
  const contact = teamContact(team)
  const paymentInfo = contact.paid
    ? `Paid (${contact.pay_method || team.payment_method || 'unknown'})`
    : contact.pay_method === 'online'
      ? `UPI pending · Ref ${contact.pay_ref || 'not provided'}`
      : contact.pay_method === 'card'
        ? 'Card payment pending'
        : 'Cash pending'
  await sendWhatsApp(
    adminNumber,
    [
      'NEW TEAM ENTRY',
      `Team #${team.id}: ${team.name}`,
      `Status: ${team.status}`,
      `Captain: ${contact.captain_name || '-'}`,
      `Phone: ${contact.captain_phone || '-'}`,
      `Players: ${(contact.players || '').replace(/\r?\n/g, ', ') || '-'}`,
      `Entry fee: ₹${team.entry_fee || 500} · ${paymentInfo}`,
      '',
      `Approve: APPROVE ${team.id}`,
      `Reject: REJECT ${team.id}`,
      `More: TEAM ${team.id}`,
    ].join('\n'), [
      { id: `approve ${team.id}`, title: 'Approve' },
      { id: `reject ${team.id}`, title: 'Reject' },
      { id: `team ${team.id}`, title: 'Team details' },
    ],
  )
}

async function assignedMatch(teamId: number) {
  const { data, error } = await supabase
    .from('matches')
    .select('round, match_no')
    .or(`team_a.eq.${teamId},team_b.eq.${teamId}`)
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data
}

async function teamCommand(command: string): Promise<string | BotReply | null> {
  const match = command.match(/^(APPROVE|REJECT|DELETE_TEAM|DELETE|PAID|UNPAID|TEAM)\s+(\d+)(?:\s+(YES))?$/i)
  if (!match) return null
  const action = match[1].toUpperCase()
  const teamId = Number(match[2])
  if (!Number.isSafeInteger(teamId)) return 'Invalid team number.'

  const team = await findTeam(teamId)
  if (!team) return `There is no team #${teamId}. Send TEAMS to see the list.`
  const contact = teamContact(team)

  if (action === 'TEAM') {
    return {
      text: [
        `Team #${team.id}: ${team.name} (${team.status})`,
        `Captain: ${contact.captain_name || '-'} · ${contact.captain_phone || '-'}`,
        `Players: ${(contact.players || '').replace(/\r?\n/g, ', ') || '-'}`,
        `Fee ₹${team.entry_fee || 500}: ${contact.paid ? `PAID (${contact.pay_method || 'unknown'})` : `${contact.pay_method || 'cash'}, not paid`}`,
        contact.pay_ref ? `UPI transaction ID: ${contact.pay_ref}` : '',
      ].filter(Boolean).join('\n'),
      buttons: [
        { id: `approve ${teamId}`, title: 'Approve' },
        { id: `reject ${teamId}`, title: 'Reject' },
        { id: `delete ${teamId}`, title: 'Delete' },
      ],
    }
  }

  if (action === 'PAID' || action === 'UNPAID') {
    const { data, error } = await supabase
      .from('team_contacts')
      .update({ paid: action === 'PAID' })
      .eq('team_id', teamId)
      .select('team_id')
      .maybeSingle()
    if (error) throw error
    if (!data) throw new Error(`Payment record for team ${teamId} was not found.`)
    return action === 'PAID'
      ? `₹500 marked as received from ${team.name}.`
      : `${team.name} is marked NOT paid.`
  }

  if (action === 'DELETE' || action === 'DELETE_TEAM') {
    if (!match[3]) {
      return {
        text: `Delete team #${teamId} ${team.name}? This cannot be undone.${contact.paid ? '\nThis team paid ₹500; arrange a refund.' : ''}`,
        buttons: [
          { id: `delete ${teamId} yes`, title: 'Yes, delete' },
          { id: 'cancel', title: 'Cancel' },
        ],
      }
    }
  }

  const fixture = await assignedMatch(teamId)
  if (fixture && (action === 'REJECT' || action === 'DELETE' || action === 'DELETE_TEAM')) {
    return `${team.name} is in match ${matchCode(fixture.round, fixture.match_no)}. Remove it from the fixtures first.`
  }

  if (action === 'DELETE' || action === 'DELETE_TEAM') {
    const { error } = await supabase.from('teams').delete().eq('id', teamId)
    if (error) throw error
    return `${team.name} is deleted.${contact.paid ? ' Remember to arrange a refund.' : ''}`
  }

  const status = action === 'APPROVE' ? 'approved' : 'rejected'
  const { data, error } = await supabase
    .from('teams')
    .update({ status })
    .eq('id', teamId)
    .select('id, name, year, status')
    .single()
  if (error) throw error
  if (status === 'approved') {
    const { count, error: countError } = await supabase
      .from('teams')
      .select('id', { count: 'exact', head: true })
      .eq('year', data.year)
      .eq('status', 'approved')
    if (countError) throw countError
    const paymentReminder = contact.paid
      ? ''
      : contact.pay_method === 'online'
        ? `\nVerify UPI ref ${contact.pay_ref || 'not provided'}, then send PAID ${teamId}.`
        : contact.pay_method === 'card'
          ? '\nCard payment must complete in secure checkout.'
          : `\nWhen ₹500 cash is received, send PAID ${teamId}.`
    return `✅ ${data.name} is approved (${count || 0}/64 teams).${paymentReminder}`
  }
  return `❌ ${data.name} is rejected.${contact.paid ? '\nThis team paid ₹500; arrange a refund.' : ''}`
}

async function listTeams(command: string) {
  if (!['NEW', 'PENDING', 'TEAMS'].includes(command.toUpperCase())) return null
  const year = await currentYear()
  let query = supabase
    .from('teams')
    .select('id, name, status, team_contacts(pay_method, paid)')
    .eq('year', year)
    .order('id')
  if (command.toUpperCase() !== 'TEAMS') query = query.eq('status', 'pending')
  const { data, error } = await query
  if (error) throw error
  if (!data?.length) return command.toUpperCase() === 'TEAMS' ? 'No teams yet.' : 'No teams are waiting.'
  const lines = data.map((team) => {
    const contact = teamContact(team)
    const icon = team.status === 'approved' ? '✅' : team.status === 'rejected' ? '❌' : '⏳'
    const prefix = command.toUpperCase() === 'TEAMS' ? `${icon} ` : ''
    return `${prefix}#${team.id} ${team.name} · ${contact.paid ? 'paid' : `${contact.pay_method || 'cash'}, not paid`}`
  })
  return `${command.toUpperCase() === 'TEAMS' ? '*All teams*' : '*Waiting teams*'}\n${lines.join('\n')}\n\nSend TEAM <id> for details.`
}

async function findMatch(reference: string): Promise<MatchRow | null> {
  if (/^\d+$/.test(reference)) {
    const year = await currentYear()
    const { data, error } = await supabase
      .from('matches')
      .select('id, year, round, match_no, team_a, team_b, score_a, score_b, winner, photo_url, team_a_photo_url, team_b_photo_url, a:teams!matches_team_a_fkey(name), b:teams!matches_team_b_fkey(name)')
      .eq('id', Number(reference))
      .eq('year', year)
      .maybeSingle()
    if (error) throw error
    return data
  }
  const code = parseMatchCode(reference)
  if (!code) return null
  const year = await currentYear()
  const { data, error } = await supabase
    .from('matches')
    .select('id, year, round, match_no, team_a, team_b, score_a, score_b, winner, photo_url, team_a_photo_url, team_b_photo_url, a:teams!matches_team_a_fkey(name), b:teams!matches_team_b_fkey(name)')
    .eq('year', year)
    .eq('round', code.round)
    .eq('match_no', code.matchNo)
    .maybeSingle()
  if (error) throw error
  return data
}

function matchLine(match: MatchRow) {
  const score = match.score_a == null || match.score_b == null
    ? 'v'
    : `${match.score_a}-${match.score_b}`
  const photo = match.photo_url || match.team_a_photo_url || match.team_b_photo_url ? ' · 📷' : ''
  return `${matchCode(match.round, match.match_no)}: ${match.a?.name || 'TBD'} ${score} ${match.b?.name || 'TBD'}${photo}`
}

async function matchCommand(command: string): Promise<string | BotReply | null> {
  const normalized = command.toUpperCase()
  if (normalized === 'MATCHES' || normalized === 'FIXTURES') {
    const year = await currentYear()
    const { data, error } = await supabase
      .from('matches')
      .select('id, year, round, match_no, team_a, team_b, score_a, score_b, winner, photo_url, team_a_photo_url, team_b_photo_url, a:teams!matches_team_a_fkey(name), b:teams!matches_team_b_fkey(name)')
      .eq('year', year)
      .order('round')
      .order('match_no')
    if (error) throw error
    const sorted = (data || []).sort((left, right) => (
      roundOrder.indexOf(left.round) - roundOrder.indexOf(right.round)
      || left.match_no - right.match_no
    ))
    return sorted.length ? `*Matches*\n${sorted.map(matchLine).join('\n')}` : 'No matches yet. Add fixtures from the website admin page.'
  }

  const clearMatch = command.match(/^CLEAR\s+(.+)$/i)
  if (clearMatch) {
    const match = await findMatch(clearMatch[1])
    if (!match) return 'I cannot find that match. Send MATCHES to see the match codes.'
    const { error } = await supabase.from('matches')
      .update({ score_a: null, score_b: null, winner: null })
      .eq('id', match.id)
    if (error) throw error
    return `Result of ${matchCode(match.round, match.match_no)} is cleared.`
  }

  const scoreMatch = command.match(/^SCORE\s+(.+?)\s+(\d{1,2})\s*[-:]\s*(\d{1,2})(?:\s+(?:WIN|PEN)\s+(\d+))?$/i)
  if (!scoreMatch) return null
  const [, reference, scoreAText, scoreBText, winnerText] = scoreMatch
  const match = await findMatch(reference)
  if (!match) return 'I cannot find that match. Send MATCHES to see the match codes.'
  if (match.team_a == null || match.team_b == null) return 'That match does not have two teams yet.'

  const scoreA = Number(scoreAText)
  const scoreB = Number(scoreBText)
  const winner = scoreA > scoreB ? match.team_a : scoreB > scoreA ? match.team_b : winnerText
  if (winner == null) {
    const code = matchCode(match.round, match.match_no)
    const commandPrefix = `score ${code} ${scoreA}-${scoreB} win `
    return {
      text: `It is a draw (${scoreA}-${scoreB}). Who won on penalties?`,
      buttons: [
        { id: `${commandPrefix}${match.team_a}`, title: (match.a?.name || 'Team A').slice(0, 20) },
        { id: `${commandPrefix}${match.team_b}`, title: (match.b?.name || 'Team B').slice(0, 20) },
        { id: 'cancel', title: 'Cancel' },
      ],
    }
  }
  const winnerId = Number(winner)
  if (winnerId !== Number(match.team_a) && winnerId !== Number(match.team_b)) {
    return 'The penalty winner must be one of the two teams in that match.'
  }

  const { data, error } = await supabase
    .from('matches')
    .update({ score_a: scoreA, score_b: scoreB, winner: winnerId })
    .eq('id', match.id)
    .select('id, year, round, match_no, team_a, team_b, score_a, score_b, winner, photo_url, team_a_photo_url, team_b_photo_url, a:teams!matches_team_a_fkey(name), b:teams!matches_team_b_fkey(name)')
    .single()
  if (error) throw error
  return `✅ ${matchLine(data)}\n${data.round === 'FINAL' ? `🏆 ${data.winner === data.team_a ? data.a?.name : data.b?.name} are the champions!` : 'Result saved.'}`
}

async function downloadWhatsAppMedia(mediaId: string) {
  const mediaResponse = await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, {
    headers: { Authorization: `Bearer ${whatsappToken}` },
  })
  if (!mediaResponse.ok) throw new Error(`Media lookup failed: ${await mediaResponse.text()}`)
  const media = await mediaResponse.json()
  const fileResponse = await fetch(media.url, {
    headers: { Authorization: `Bearer ${whatsappToken}` },
  })
  if (!fileResponse.ok) throw new Error(`Media download failed: ${await fileResponse.text()}`)
  const bytes = await fileResponse.arrayBuffer()
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('Photo must be smaller than 10 MB.')
  return { bytes, mime: fileResponse.headers.get('content-type') || media.mime_type || 'image/jpeg' }
}

async function handlePhoto(caption: string, mediaId: string) {
  const photoCaption = caption.trim().replace(/^PHOTO\s+/i, '')
  const sideMatch = photoCaption.match(/^(.*?)\s+([AB])$/i)
  const reference = sideMatch ? sideMatch[1].trim() : photoCaption
  const side = sideMatch?.[2].toLowerCase()
  const match = await findMatch(reference)
  if (!match) throw new Error('Match not found. Use a caption such as R64-1 A or PHOTO R64-1 B.')
  const media = await downloadWhatsAppMedia(mediaId)
  const extension = media.mime.includes('png') ? 'png' : media.mime.includes('webp') ? 'webp' : 'jpg'
  const path = `${match.year}/whatsapp-match-${match.id}-${Date.now()}.${extension}`
  const { error: uploadError } = await supabase.storage
    .from('match-squad-photos')
    .upload(path, new Uint8Array(media.bytes), {
      contentType: media.mime,
      upsert: true,
    })
  if (uploadError) throw uploadError
  const publicUrl = supabase.storage.from('match-squad-photos').getPublicUrl(path).data.publicUrl
  const photoUpdate = side === 'a'
    ? { team_a_photo_url: publicUrl }
    : side === 'b'
      ? { team_b_photo_url: publicUrl }
      : { photo_url: publicUrl }
  const { error } = await supabase.from('matches').update(photoUpdate).eq('id', match.id)
  if (error) throw error
  const teamName = side === 'a' ? match.a?.name || 'Team A' : side === 'b' ? match.b?.name || 'Team B' : 'match'
  return `Photo saved for ${teamName} in ${matchCode(match.round, match.match_no)}.`
}

async function verifyNotificationSecret(request: Request) {
  const suppliedSecrets = [
    request.headers.get('x-atk-secret'),
    request.headers.get('x-whatsapp-webhook-secret'),
  ].filter((secret): secret is string => Boolean(secret))
  if (!suppliedSecrets.length) return false
  if (legacyWebhookSecret && suppliedSecrets.includes(legacyWebhookSecret)) return true

  for (const supplied of suppliedSecrets) {
    const { data, error } = await supabase.rpc('bot_secret_ok', { p_secret: supplied })
    if (error) {
      console.error('WhatsApp webhook secret check failed:', error.message)
      continue
    }
    if (data === true) return true
  }
  return false
}

async function verifyMetaSignature(request: Request, rawBody: string) {
  if (!metaAppSecret) return false
  const signature = request.headers.get('x-hub-signature-256') || ''
  if (!/^sha256=[a-f0-9]{64}$/i.test(signature)) return false
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(metaAppSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)))
  const expected = `sha256=${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
  if (expected.length !== signature.length) return false
  let difference = 0
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ signature.toLowerCase().charCodeAt(index)
  }
  return difference === 0
}

async function handleNotification(body: WhatsAppWebhookBody, request: Request) {
  if (!await verifyNotificationSecret(request)) return json({ error: 'Forbidden' }, 403)
  const teamId = Number(body.team_id || body.record?.id)
  if (!Number.isSafeInteger(teamId) || teamId <= 0) return json({ error: 'Invalid team ID' }, 400)
  const { data: claim, error: claimError } = await supabase.rpc('claim_whatsapp_team_notification', { p_team_id: teamId })
  if (claimError) throw claimError
  if (claim !== 'claimed') {
    if (claim === 'delivered') {
      const { error } = await supabase
        .from('whatsapp_notifications')
        .update({ delivered_at: new Date().toISOString() })
        .eq('kind', 'team_entry')
        .eq('team_id', teamId)
        .is('delivered_at', null)
      if (error) throw error
    }
    return json({ ok: true, duplicate: true })
  }

  try {
    await sendTeamNotification(teamId)
    const { error: completeError } = await supabase.rpc('complete_whatsapp_team_notification', { p_team_id: teamId })
    if (completeError) throw completeError
    const { error: notificationError } = await supabase
      .from('whatsapp_notifications')
      .update({ delivered_at: new Date().toISOString() })
      .eq('kind', 'team_entry')
      .eq('team_id', teamId)
      .is('delivered_at', null)
    if (notificationError) throw notificationError
  } catch (error) {
    const { error: releaseError } = await supabase.rpc('release_whatsapp_team_notification', { p_team_id: teamId })
    if (releaseError) console.error('Unable to release WhatsApp notification claim:', releaseError.message)
    throw error
  }
  return json({ ok: true })
}

async function handleAdminMessage(message: WhatsAppMessage, sender: string) {
  const command = normalizeCommand(
    message.text?.body
    || message.interactive?.button_reply?.id
    || message.interactive?.list_reply?.id
    || message.image?.caption
    || '',
  )
  try {
    if (message.type === 'image' && message.image?.id) {
      await sendWhatsApp(sender, await handlePhoto(command, message.image.id))
      return
    }
    if (/^CANCEL$/i.test(command)) {
      await sendWhatsApp(sender, 'OK, nothing changed.')
      return
    }
    const teamReply = await teamCommand(command)
    if (teamReply) {
      if (typeof teamReply === 'string') await sendWhatsApp(sender, teamReply)
      else await sendWhatsApp(sender, teamReply.text, teamReply.buttons)
      return
    }
    const teamsReply = await listTeams(command)
    if (teamsReply) {
      await sendWhatsApp(sender, teamsReply)
      return
    }
    const matchesReply = await matchCommand(command)
    if (matchesReply) {
      if (typeof matchesReply === 'string') await sendWhatsApp(sender, matchesReply)
      else await sendWhatsApp(sender, matchesReply.text, matchesReply.buttons)
      return
    }
    await sendWhatsApp(
      sender,
      'Commands:\nNEW · TEAMS · TEAM <id>\nAPPROVE <id> · REJECT <id> · DELETE <id>\nPAID <id> · UNPAID <id>\nMATCHES · SCORE R64-1 2-1 · CLEAR R64-1\nTeam photos: send an image captioned R64-1 A or R64-1 B',
    )
  } catch (error) {
    await sendWhatsApp(sender, `Error: ${error instanceof Error ? error.message : String(error)}`)
  }
}

Deno.serve(async (request) => {
  const url = new URL(request.url)

  if (request.method === 'GET') {
    const mode = url.searchParams.get('hub.mode')
    const token = url.searchParams.get('hub.verify_token')
    const challenge = url.searchParams.get('hub.challenge')
    if (mode === 'subscribe' && verifyToken && token === verifyToken && challenge) return new Response(challenge)
    return new Response('Forbidden', { status: 403 })
  }

  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const rawBody = await request.text()
  let body: WhatsAppWebhookBody | null
  try {
    body = JSON.parse(rawBody)
  } catch {
    return json({ error: 'Invalid body' }, 400)
  }
  if (!body || typeof body !== 'object') return json({ error: 'Invalid body' }, 400)

  if (body.kind === 'team_entry' || body.team_id || body.record?.id) {
    try {
      return await handleNotification(body, request)
    } catch (error) {
      console.error('WhatsApp notification failed:', error)
      return json({ error: 'Unable to send team notification' }, 500)
    }
  }

  if (!await verifyMetaSignature(request, rawBody)) return json({ error: 'Invalid WhatsApp signature' }, 403)
  const messages = body.entry?.[0]?.changes?.[0]?.value?.messages
  if (!Array.isArray(messages)) return json({ ok: true })
  for (const message of messages) {
    const sender = String(message.from || '').replace(/\D/g, '')
    if (sender === adminNumber) await handleAdminMessage(message, sender)
  }
  return json({ ok: true })
})
