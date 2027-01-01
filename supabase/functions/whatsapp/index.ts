import { createClient } from 'npm:@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL')!
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const whatsappToken = Deno.env.get('WHATSAPP_TOKEN')!
const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')!
const verifyToken = Deno.env.get('WHATSAPP_VERIFY_TOKEN')!
const adminNumber = (Deno.env.get('WHATSAPP_ADMIN_NUMBER') || '917868927511').replace(/\D/g, '')
const webhookSecret = Deno.env.get('WHATSAPP_WEBHOOK_SECRET') || ''

const supabase = createClient(supabaseUrl, serviceRoleKey)

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function sendWhatsApp(to: string, text: string) {
  if (!whatsappToken || !phoneNumberId) throw new Error('WhatsApp credentials are not configured.')
  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${whatsappToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { preview_url: false, body: text },
    }),
  })
  if (!response.ok) throw new Error(`WhatsApp send failed: ${await response.text()}`)
}

async function sendTeamNotification(teamId: number) {
  const { data: team } = await supabase
    .from('teams')
    .select('id, name, year, status, team_contacts(captain_name, captain_phone, players)')
    .eq('id', teamId)
    .single()
  if (!team) throw new Error(`Team ${teamId} was not found.`)

  const contact = team.team_contacts?.[0]
  await sendWhatsApp(
    adminNumber,
    [
      'NEW TEAM ENTRY',
      `Team: ${team.name}`,
      `Team ID: ${team.id}`,
      `Captain: ${contact?.captain_name || '-'}`,
      `Phone: ${contact?.captain_phone || '-'}`,
      `Players: ${(contact?.players || '').replace(/\n/g, ', ') || '-'}`,
      '',
      `Approve: APPROVE ${team.id}`,
      `Reject: REJECT ${team.id}`,
      `Delete: DELETE_TEAM ${team.id}`,
    ].join('\n'),
  )
}

async function handleTeamCommand(command: string) {
  const match = command.match(/^(APPROVE|REJECT|DELETE_TEAM)\s+(\d+)$/i)
  if (!match) return null
  const [, action, idText] = match
  const teamId = Number(idText)

  if (action.toUpperCase() === 'DELETE_TEAM') {
    const { error } = await supabase.from('teams').delete().eq('id', teamId)
    if (error) throw error
    return `Team ${teamId} deleted.`
  }

  const status = action.toUpperCase() === 'APPROVE' ? 'approved' : 'rejected'
  const { error } = await supabase.from('teams').update({ status }).eq('id', teamId)
  if (error) throw error
  return `Team ${teamId} ${status}.`
}

async function handleScoreCommand(command: string) {
  const match = command.match(/^SCORE\s+(\d+)\s+(\d+)\s*[-–]\s*(\d+)$/i)
  if (!match) return null
  const [, idText, scoreAText, scoreBText] = match
  const matchId = Number(idText)
  const scoreA = Number(scoreAText)
  const scoreB = Number(scoreBText)
  const { data, error } = await supabase
    .from('matches')
    .update({ score_a: scoreA, score_b: scoreB })
    .eq('id', matchId)
    .select('id, round, match_no')
    .single()
  if (error) throw error
  return `Match ${data.id} score updated: ${scoreA}-${scoreB}.`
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
  return {
    bytes: await fileResponse.arrayBuffer(),
    mime: fileResponse.headers.get('content-type') || 'image/jpeg',
  }
}

async function handlePhoto(matchId: number, mediaId: string) {
  const media = await downloadWhatsAppMedia(mediaId)
  const extension = media.mime.includes('png') ? 'png' : media.mime.includes('webp') ? 'webp' : 'jpg'
  const path = `${Deno.env.get('SUPABASE_ANON_YEAR') || '2027'}/whatsapp-match-${matchId}-${Date.now()}.${extension}`
  const { error: uploadError } = await supabase.storage
    .from('match-squad-photos')
    .upload(path, new Uint8Array(media.bytes), {
      contentType: media.mime,
      upsert: true,
    })
  if (uploadError) throw uploadError
  const { data: publicUrl } = supabase.storage.from('match-squad-photos').getPublicUrl(path)
  const { error } = await supabase
    .from('matches')
    .update({ squad_photo_url: publicUrl.publicUrl })
    .eq('id', matchId)
  if (error) throw error
  return `Match ${matchId} squad photo updated.`
}

Deno.serve(async (request) => {
  const url = new URL(request.url)

  if (request.method === 'GET') {
    const mode = url.searchParams.get('hub.mode')
    const token = url.searchParams.get('hub.verify_token')
    const challenge = url.searchParams.get('hub.challenge')
    if (mode === 'subscribe' && token === verifyToken) return new Response(challenge)
    return new Response('Forbidden', { status: 403 })
  }

  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  if (webhookSecret && request.headers.get('x-whatsapp-webhook-secret') !== webhookSecret) {
    return json({ error: 'Forbidden' }, 403)
  }

  const body = await request.json().catch(() => null)
  if (!body) return json({ error: 'Invalid body' }, 400)

  if (body.kind === 'team_entry' || body.record?.id) {
    const teamId = body.team_id || body.record?.id
    if (teamId) {
      await sendTeamNotification(Number(teamId))
      if (body.notification_id) {
        await supabase.from('whatsapp_notifications').update({ delivered_at: new Date().toISOString() }).eq('id', body.notification_id)
      }
    }
    return json({ ok: true })
  }

  const message = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0]
  if (!message) return json({ ok: true })
  const sender = (message.from || '').replace(/\D/g, '')
  if (sender !== adminNumber) return json({ ok: true })

  const command = (message.text?.body || '').trim()
  try {
    const teamReply = await handleTeamCommand(command)
    if (teamReply) {
      await sendWhatsApp(sender, teamReply)
      return json({ ok: true })
    }
    const scoreReply = await handleScoreCommand(command)
    if (scoreReply) {
      await sendWhatsApp(sender, scoreReply)
      return json({ ok: true })
    }
    if (message.type === 'image' && /^PHOTO\s+\d+/i.test(command)) {
      const photoMatch = command.match(/^PHOTO\s+(\d+)/i)
      const mediaId = message.image?.id
      if (photoMatch && mediaId) {
        const photoReply = await handlePhoto(Number(photoMatch[1]), mediaId)
        await sendWhatsApp(sender, photoReply)
        return json({ ok: true })
      }
    }
    await sendWhatsApp(
      sender,
      'Commands:\nAPPROVE <team-id>\nREJECT <team-id>\nDELETE_TEAM <team-id>\nSCORE <match-id> <team-a-score>-<team-b-score>\nPHOTO <match-id> (send as image caption)',
    )
  } catch (error) {
    await sendWhatsApp(sender, `Error: ${error instanceof Error ? error.message : String(error)}`)
  }
  return json({ ok: true })
})
