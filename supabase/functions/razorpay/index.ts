import { createClient } from 'npm:@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)
const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID') || ''
const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET') || ''
const entryFeePaise = 50000
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders })
}

function encodeHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqual(left: string, right: string) {
  if (left.length !== right.length) return false
  let mismatch = 0
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return mismatch === 0
}

async function hmacSha256(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return encodeHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))))
}

async function razorpayRequest(path: string, init?: RequestInit) {
  if (!razorpayKeyId || !razorpayKeySecret) {
    throw new Error('Card payments are not configured. Please choose UPI or cash, or contact the organisers.')
  }
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`,
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })
  const result = await response.json()
  if (!response.ok) {
    console.error('Razorpay API error:', response.status, result)
    throw new Error('Razorpay could not process this request. Please try again or choose another payment method.')
  }
  return result
}

async function createOrder(teamId: number) {
  const { data: contact, error: contactError } = await supabase
    .from('team_contacts')
    .select('team_id, pay_method, paid, payment_order_id')
    .eq('team_id', teamId)
    .single()
  if (contactError) throw contactError
  if (contact.pay_method !== 'card') throw new Error('This registration is not set to pay by card.')
  if (contact.paid) throw new Error('This team entry is already paid.')

  const { data: team, error: teamError } = await supabase
    .from('teams')
    .select('id, name, year, status, entry_fee')
    .eq('id', teamId)
    .single()
  if (teamError) throw teamError
  if (team.status === 'rejected') throw new Error('This team entry is not eligible for payment.')

  let order = contact.payment_order_id
    ? await razorpayRequest(`/orders/${encodeURIComponent(contact.payment_order_id)}`)
    : null
  if (order?.status === 'paid') {
    throw new Error('Razorpay reports this order paid. Contact the organisers to confirm your team entry.')
  }
  if (order && order.status !== 'created') order = null
  if (!order) {
    order = await razorpayRequest('/orders', {
      method: 'POST',
      body: JSON.stringify({
        amount: entryFeePaise,
        currency: 'INR',
        receipt: `atk-${team.year}-${team.id}-${crypto.randomUUID().slice(0, 8)}`,
        notes: { team_id: String(team.id), team_name: team.name },
      }),
    })
  }
  if (order.amount !== entryFeePaise || order.currency !== 'INR' || !order.id) {
    throw new Error('Razorpay returned an invalid payment order.')
  }

  const { data: updatedContact, error: updateError } = await supabase
    .from('team_contacts')
    .update({ payment_order_id: order.id })
    .eq('team_id', teamId)
    .eq('pay_method', 'card')
    .eq('paid', false)
    .select('team_id')
    .maybeSingle()
  if (updateError) throw updateError
  if (!updatedContact) throw new Error('Unable to prepare payment for this team.')

  return {
    orderId: order.id,
    keyId: razorpayKeyId,
    amount: entryFeePaise,
    currency: 'INR',
    name: 'ATK FC',
    description: `Team registration · ${team.name}`,
  }
}

async function verifyPayment(teamId: number, payload: Record<string, unknown>) {
  const orderId = String(payload.razorpay_order_id || '')
  const paymentId = String(payload.razorpay_payment_id || '')
  const signature = String(payload.razorpay_signature || '')
  if (!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^[a-f0-9]{64}$/i.test(signature)) {
    throw new Error('Invalid Razorpay payment confirmation.')
  }

  const { data: contact, error: contactError } = await supabase
    .from('team_contacts')
    .select('team_id, pay_method, paid, payment_order_id, payment_id')
    .eq('team_id', teamId)
    .single()
  if (contactError) throw contactError
  if (contact.paid && contact.payment_id === paymentId) return { verified: true, alreadyVerified: true }
  if (contact.pay_method !== 'card' || contact.payment_order_id !== orderId) {
    throw new Error('This payment does not match the active team checkout.')
  }

  const expectedSignature = await hmacSha256(razorpayKeySecret, `${orderId}|${paymentId}`)
  if (!timingSafeEqual(expectedSignature, signature.toLowerCase())) {
    throw new Error('Razorpay signature verification failed.')
  }

  let payment = await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`)
  if (
    payment.order_id !== orderId
    || !['authorized', 'captured'].includes(payment.status)
    || payment.amount !== entryFeePaise
    || payment.currency !== 'INR'
  ) {
    throw new Error('Payment is not captured for the ₹500 team entry.')
  }
  if (payment.status === 'authorized') {
    payment = await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}/capture`, {
      method: 'POST',
      body: JSON.stringify({ amount: entryFeePaise, currency: 'INR' }),
    })
  }
  if (payment.status !== 'captured') throw new Error('Razorpay has not captured this payment yet.')

  const { data: updatedContact, error: updateError } = await supabase
    .from('team_contacts')
    .update({ paid: true, pay_ref: paymentId, payment_id: paymentId })
    .eq('team_id', teamId)
    .eq('pay_method', 'card')
    .eq('payment_order_id', orderId)
    .eq('paid', false)
    .select('team_id')
    .maybeSingle()
  if (updateError) throw updateError
  if (!updatedContact) {
    const { data: latest, error: latestError } = await supabase
      .from('team_contacts')
      .select('paid, payment_id')
      .eq('team_id', teamId)
      .single()
    if (latestError) throw latestError
    if (!latest.paid || latest.payment_id !== paymentId) throw new Error('Payment confirmation could not be saved.')
  }
  return { verified: true }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405)

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return respond({ error: 'Invalid request body' }, 400)
  }

  if (body.action === 'check_config') {
    return respond({ configured: Boolean(razorpayKeyId && razorpayKeySecret) })
  }

  const teamId = Number(body.teamId)
  if (!Number.isSafeInteger(teamId) || teamId <= 0) return respond({ error: 'Invalid team ID' }, 400)

  try {
    if (body.action === 'create_order') {
      return respond(await createOrder(teamId))
    }
    if (body.action === 'verify_payment') {
      return respond(await verifyPayment(teamId, body))
    }
    return respond({ error: 'Unknown payment action' }, 400)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Payment request failed.'
    return respond({ error: message }, 400)
  }
})
