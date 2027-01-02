import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { supabase } from './supabase.js'

const rounds = [
  ['R64', 'Round of 64'],
  ['R32', 'Round of 32'],
  ['R16', 'Round of 16'],
  ['QF', 'Quarter-finals'],
  ['SF', 'Semi-finals'],
  ['3RD', '3rd place'],
  ['FINAL', 'Final'],
]

const indiaDateTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
})
const teamEntryFee = 500
const teamEntryUpiId = 'surya.meslio@okicici'
const teamEntryUpiUrl = `upi://pay?${new URLSearchParams({
  pa: teamEntryUpiId,
  pn: 'ATK FC',
  am: String(teamEntryFee),
  cu: 'INR',
  tn: 'ATK FC team entry',
}).toString()}`
const razorpayCheckoutUrl = 'https://checkout.razorpay.com/v1/checkout.js'

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const existingScript = document.querySelector(`script[src="${razorpayCheckoutUrl}"]`)
    if (existingScript) {
      existingScript.addEventListener('load', resolve, { once: true })
      existingScript.addEventListener('error', () => reject(new Error('Unable to load secure card checkout.')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = razorpayCheckoutUrl
    script.async = true
    script.onload = resolve
    script.onerror = () => reject(new Error('Unable to load secure card checkout.'))
    document.body.appendChild(script)
  })
}

function databaseMessage(error) {
  if (error?.code === '23505') return 'Team name already taken'
  if (error?.code === '23514') return 'Please check your details'
  if (error?.code === 'PGRST202') {
    return 'Team registration is not ready on the server. Apply the tournament compatibility migration in Supabase, then reload the API schema cache.'
  }
  return error?.message || 'Something went wrong. Please try again.'
}

async function fetchYear() {
  if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
  const { data: year, error } = await supabase.rpc('tournament_year')
  if (error) throw error
  if (year == null) throw new Error('The tournament year is not available.')
  return year
}

export function TournamentRegistration({ onEntryReceived }) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('upi')
  const [registeredTeamId, setRegisteredTeamId] = useState(null)
  const [copiedUpiId, setCopiedUpiId] = useState(false)
  const [showMobileQr, setShowMobileQr] = useState(false)
  const [playerFields, setPlayerFields] = useState([0, 1, 2])
  const nextPlayerId = useRef(3)

  async function copyUpiId() {
    try {
      await navigator.clipboard.writeText(teamEntryUpiId)
      setCopiedUpiId(true)
      window.setTimeout(() => setCopiedUpiId(false), 1600)
    } catch {
      setError('Unable to copy the UPI ID. Please copy it manually.')
    }
  }

  async function startCardPayment(teamId = registeredTeamId) {
    if (!teamId || !supabase) return
    setError('')
    setSubmitting(true)
    try {
      const { data: order, error: orderError } = await supabase.functions.invoke('razorpay', {
        body: { action: 'create_order', teamId },
      })
      if (orderError) throw orderError
      if (!order?.orderId || !order?.keyId) throw new Error(order?.error || 'Unable to start secure card checkout.')
      await loadRazorpayCheckout()
      if (!window.Razorpay) throw new Error('Secure card checkout did not load.')

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: order.name,
        description: order.description,
        order_id: order.orderId,
        image: '/images/atk-fc-logo.png',
        theme: { color: '#b89962' },
        handler: async (paymentResponse) => {
          setSubmitting(true)
          setError('')
          try {
            const { data: verification, error: verificationError } = await supabase.functions.invoke('razorpay', {
              body: {
                action: 'verify_payment',
                teamId,
                razorpay_order_id: paymentResponse.razorpay_order_id,
                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                razorpay_signature: paymentResponse.razorpay_signature,
              },
            })
            if (verificationError) throw verificationError
            if (!verification?.verified) throw new Error(verification?.error || 'Payment could not be verified.')
            setRegisteredTeamId(null)
            setMessage(`₹${teamEntryFee} card payment received and verified. Your team entry is awaiting approval.`)
            onEntryReceived?.()
          } catch (verificationError) {
            setError(verificationError?.message || 'Payment was received but could not be verified. Contact the organisers with your payment ID.')
          } finally {
            setSubmitting(false)
          }
        },
        modal: {
          ondismiss: () => setMessage('Checkout closed. Your team entry is saved; you can reopen secure payment.'),
        },
      })
      checkout.on('payment.failed', (failure) => {
        setError(failure?.error?.description || 'Card payment failed. You can retry secure checkout.')
        setSubmitting(false)
      })
      checkout.open()
    } catch (checkoutError) {
      setError(checkoutError?.message || 'Unable to start secure card checkout.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const formElement = event.currentTarget
    setError('')
    setMessage('')
    if (!supabase) {
      setError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
      return
    }

    const formData = new FormData(event.currentTarget)
    const playerNames = formData.getAll('playerName').map((name) => name.trim()).filter(Boolean)
    const submittedPaymentMethod = paymentMethod === 'upi' ? 'online' : paymentMethod
    setSubmitting(true)
    try {
      if (submittedPaymentMethod === 'card') {
        const { data: gatewayStatus, error: gatewayError } = await supabase.functions.invoke('razorpay', {
          body: { action: 'check_config' },
        })
        if (gatewayError) throw gatewayError
        if (!gatewayStatus?.configured) {
          throw new Error('Card checkout is not configured yet. Please choose UPI or cash for now.')
        }
      }

      const { data: teamId, error: submitError } = await supabase.rpc('register_team_with_payment', {
        p_name: formData.get('teamName').trim(),
        p_captain: formData.get('captainName').trim(),
        p_phone: formData.get('captainPhone').trim(),
        p_players: playerNames.join('\n'),
        p_payment_method: submittedPaymentMethod,
        p_payment_ref: submittedPaymentMethod === 'online' ? formData.get('paymentRef').trim() : null,
      })
      if (submitError) throw submitError
      if (submittedPaymentMethod === 'card') {
        const newTeamId = Number(teamId)
        if (!Number.isSafeInteger(newTeamId) || newTeamId <= 0) throw new Error('Team entry was created, but checkout could not identify it. Contact the organisers before trying again.')
        setRegisteredTeamId(newTeamId)
        setMessage('Team entry saved. Complete secure card payment to finish registration.')
      } else {
        setMessage(submittedPaymentMethod === 'online'
          ? 'Entry received. UPI payment is pending admin verification.'
          : 'Entry received. Pay ₹500 in cash to the tournament organisers.')
      }
      formElement.reset()
      setPlayerFields([0, 1, 2])
      nextPlayerId.current = 3
      onEntryReceived?.()
    } catch (submitError) {
      setError(databaseMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
      <form className="tournament-form" onSubmit={handleSubmit}>
        {!registeredTeamId ? (
          <>
            <section className="tournament-form-step">
              <header className="tournament-step-heading">
                <span className="tournament-step-number">1</span>
                <div><h4>Team</h4><p>All fields are required</p></div>
              </header>
              <div className="tournament-details-grid">
                <label className="form-field tournament-team-name">
                  <span>Team name</span>
                  <input name="teamName" minLength={2} maxLength={40} placeholder="Enter team name" required />
                </label>
                <label className="form-field">
                  <span>Captain name</span>
                  <input name="captainName" minLength={2} maxLength={40} placeholder="Enter captain name" autoComplete="name" required />
                </label>
                <label className="form-field">
                  <span>Captain phone</span>
                  <input name="captainPhone" type="tel" inputMode="tel" pattern="\+?[0-9]{10,13}" minLength={10} maxLength={14} placeholder="Enter phone number" autoComplete="tel" required />
                </label>
              </div>
            </section>

            <section className="tournament-form-step tournament-players-step">
              <header className="tournament-step-heading">
                <span className="tournament-step-number">2</span>
                <div><h4>Players (optional)</h4><p>Match lineups can vary during the tournament</p></div>
              </header>
              <div className="tournament-player-list">
                <div className="tournament-player-fields">
                  {playerFields.map((fieldId, index) => (
                    <div className="tournament-player-input" key={fieldId}>
                      <span className="tournament-player-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      <input
                        name="playerName"
                        aria-label={`Player ${index + 1} name`}
                        maxLength={40}
                        placeholder="Player name (optional)"
                      />
                      {index >= 3 && (
                        <button
                          className="remove-player-button"
                          type="button"
                          aria-label={`Remove player ${index + 1}`}
                          onClick={() => setPlayerFields((fields) => fields.filter((id) => id !== fieldId))}
                        >×</button>
                      )}
                    </div>
                  ))}
                  {playerFields.length < 5 && (
                    <button
                      className="add-player-button"
                      type="button"
                      onClick={() => {
                        setPlayerFields((fields) => [...fields, nextPlayerId.current])
                        nextPlayerId.current += 1
                      }}
                    >+ Add player</button>
                  )}
                </div>
              </div>
            </section>

            <section className="tournament-form-step tournament-payment-step">
              <header className="tournament-step-heading">
                <span className="tournament-step-number">3</span>
                <div><h4>Payment</h4><p>Choose how you’d like to pay</p></div>
              </header>
              <div className="tournament-payment-panel">
                <div className="tournament-payment-tabs" role="tablist" aria-label="Payment method">
                  {[
                    ['upi', 'UPI'],
                    ['card', 'Card'],
                    ['cash', 'Cash'],
                  ].map(([method, label]) => (
                    <button
                      key={method}
                      type="button"
                      role="tab"
                      aria-selected={paymentMethod === method}
                      className={paymentMethod === method ? 'active' : ''}
                      onClick={() => setPaymentMethod(method)}
                    >
                      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                        {method === 'upi' && <><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M6 8h8M6 11h5" /></>}
                        {method === 'card' && <><rect x="2.5" y="4.5" width="15" height="11" rx="2" /><path d="M3 8h14M6 12h3" /></>}
                        {method === 'cash' && <><rect x="2.5" y="5" width="15" height="10" rx="2" /><circle cx="10" cy="10" r="2.5" /><path d="M5 8h.01M15 12h.01" /></>}
                      </svg>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="tournament-payment-content" role="tabpanel">
                  {paymentMethod === 'upi' && (
                    <>
                      <div className="tournament-upi-instructions">
                        <div className={`tournament-upi-qr-card ${showMobileQr ? 'is-open' : ''}`}>
                          <QRCodeSVG value={teamEntryUpiUrl} size={160} level="M" />
                        </div>
                        <div className="tournament-upi-guide">
                          <strong>Pay exactly ₹{teamEntryFee}</strong>
                          <p>Scan with GPay, PhonePe, Paytm, BHIM or any UPI app.</p>
                          <div className="tournament-upi-id">
                            <span>{teamEntryUpiId}</span>
                            <button type="button" onClick={copyUpiId}>{copiedUpiId ? 'Copied' : 'Copy'}</button>
                          </div>
                        </div>
                      </div>
                      <button className="tournament-upi-qr-toggle" type="button" onClick={() => setShowMobileQr((visible) => !visible)}>
                        {showMobileQr ? 'Hide QR code' : 'Show QR code for another phone'}
                      </button>
                      <a className="tournament-upi-open" href={teamEntryUpiUrl}>Open UPI app to pay</a>
                      <label className="form-field tournament-utr-field">
                        <span>UPI transaction ID / UTR</span>
                        <input name="paymentRef" aria-label="UPI transaction ID or UTR" inputMode="numeric" pattern="[0-9]{12}" minLength={12} maxLength={12} placeholder="Enter your 12-digit UTR" required />
                        <small>After paying, copy it from your UPI app’s payment history.</small>
                      </label>
                    </>
                  )}
                  {paymentMethod === 'card' && (
                    <div className="tournament-card-checkout">
                      <p>Pay on Razorpay’s secure checkout</p>
                      <span>You'll be redirected to a secure third-party gateway. ATK FC does not store your card or account details.</span>
                      <div className="tournament-card-brands" aria-label="Accepted payment cards"><span>VISA</span><span>Mastercard</span><span>RuPay</span></div>
                    </div>
                  )}
                  {paymentMethod === 'cash' && (
                    <div className="tournament-cash-checkout">
                      <strong>Pay ₹{teamEntryFee} to the tournament organisers.</strong>
                      <span>Your entry will be marked pending until cash receipt is confirmed.</span>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        ) : (
          <div className="tournament-card-pending">
            <strong>Team entry saved · #{registeredTeamId}</strong>
            <span>Complete the ₹{teamEntryFee} secure card payment to finish registration.</span>
            <button className="button button-gold" type="button" onClick={() => startCardPayment()} disabled={submitting}>
              {submitting ? 'CONNECTING…' : `PAY ₹${teamEntryFee} SECURELY`}
            </button>
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="form-success" role="status">{message}</p>}
        {!registeredTeamId && (
          <button className="button button-gold tournament-submit" type="submit" disabled={submitting}>
            {submitting
              ? 'SAVING ENTRY…'
              : paymentMethod === 'card'
                ? `Continue to pay ₹${teamEntryFee}`
                : paymentMethod === 'cash'
                  ? 'Register and pay in cash'
                  : 'Register team'}
          </button>
        )}
      </form>
  )
}

export function RegisteredTeams({ refreshKey }) {
  const [registeredTeams, setRegisteredTeams] = useState([])
  const [teamsError, setTeamsError] = useState('')
  const [teamsLoading, setTeamsLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function loadTeams() {
      setTeamsLoading(true)
      setTeamsError('')
      if (!supabase) {
        setTeamsError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
        setTeamsLoading(false)
        return
      }
      try {
        const { data, error: queryError } = await supabase.rpc('public_teams')
        if (queryError) throw queryError
        if (active) setRegisteredTeams(data || [])
      } catch (loadError) {
        if (active) setTeamsError(loadError?.message || 'Unable to load registered teams.')
      } finally {
        if (active) setTeamsLoading(false)
      }
    }
    loadTeams()
    return () => { active = false }
  }, [refreshKey])

  const teamCount = registeredTeams.length
  const placesLeft = Math.max(0, 64 - teamCount)
  const progress = Math.min(100, (teamCount / 64) * 100)

  return (
    <section className="registered-teams" aria-live="polite">
      <div className="registered-teams-heading">
        <h3>REGISTERED TEAMS</h3>
        <div className="registered-teams-progress">
          <strong>{teamCount} / 64 TEAMS</strong>
          <span className="registered-progress-track"><span style={{ width: `${progress}%` }} /></span>
        </div>
      </div>
      {teamsError && <p className="form-error" role="alert">{teamsError}</p>}
      {teamsLoading ? <p className="admin-note">Loading teams…</p> : !teamsError && (
        <>
          {teamCount === 0 && <p className="admin-note">No teams yet</p>}
          <div className="registered-team-grid">
            {registeredTeams.map((team, index) => {
              const players = (team.players || '').split('\n').map((player) => player.trim()).filter(Boolean)
              const teamId = team.id ?? team.team_id
              const teamName = team.name ?? team.team_name
              return (
                <article className="registered-team-card" key={teamId || `${teamName}-${index}`}>
                  <header className="registered-team-card-heading">
                    <span className="team-letter-badge">{(teamName || 'T').charAt(0).toUpperCase()}</span>
                    <div>
                      <strong>{teamName}</strong>
                      <span>Captain · {team.captain_name}</span>
                    </div>
                    <span className="registered-team-number">#{String(index + 1).padStart(2, '0')}</span>
                  </header>
                  <ul className="registered-team-players">
                    {players.map((player, playerIndex) => (
                      <li key={`${playerIndex}-${player}`}>
                        <span>{String(playerIndex + 1).padStart(2, '0')}</span>
                        <b>{player}</b>
                      </li>
                    ))}
                  </ul>
                </article>
              )
            })}
            {placesLeft > 0 && (
              <a className="registered-team-card registered-team-join" href="#team-entry">
                <strong>+ Your team here</strong>
                <span>{placesLeft} {placesLeft === 1 ? 'place' : 'places'} left</span>
              </a>
            )}
          </div>
        </>
      )}
    </section>
  )
}

export function TournamentFixtures() {
  const [fixtures, setFixtures] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const year = await fetchYear()
        const { data, error: queryError } = await supabase
          .from('matches')
          .select('id, year, round, match_no, team_a, team_b, starts_at, score_a, score_b, winner, team_a_players, team_b_players, team_a_photo_url, team_b_photo_url, squad_photo_url:photo_url, a:teams!matches_team_a_fkey(name), b:teams!matches_team_b_fkey(name)')
          .eq('year', year)
        if (queryError) throw queryError
        if (active) setFixtures(data || [])
      } catch (loadError) {
        if (active) setError(loadError?.message || 'Unable to load fixtures.')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [])

  return (
    <div className="tournament-fixtures">
      <div className="tournament-subtitle">
        <span>LIVE DRAW</span>
        <h3>FIXTURES</h3>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <p className="admin-note">Loading fixtures…</p> : (
        <div className="fixture-rounds">
          {rounds.map(([code, label]) => {
            const roundFixtures = fixtures.filter((match) => match.round === code)
            return (
              <section className="fixture-round" key={code}>
                <h4>{label}</h4>
                {roundFixtures.length ? roundFixtures.map((match) => {
                  const sideSquads = [
                    { key: 'a', name: match.a?.name || 'Team A', photo: match.team_a_photo_url, players: (match.team_a_players || '').split(/\r?\n/).map((player) => player.trim()).filter(Boolean) },
                    { key: 'b', name: match.b?.name || 'Team B', photo: match.team_b_photo_url, players: (match.team_b_players || '').split(/\r?\n/).map((player) => player.trim()).filter(Boolean) },
                  ]
                  const hasSideSquads = sideSquads.some((squad) => squad.photo || squad.players.length)
                  return (
                  <article className="tournament-fixture" key={match.id}>
                    <div className="fixture-topline">
                      <strong>Match {match.match_no}</strong>
                      {match.starts_at && <time dateTime={match.starts_at}>{indiaDateTime.format(new Date(match.starts_at))} IST</time>}
                    </div>
                    <div className="fixture-teams">
                      <span>{match.a?.name || 'TBD'}</span>
                      <span className="fixture-opponent">{match.b?.name || 'TBD'}</span>
                      {match.score_a != null && match.score_b != null && <b>{match.score_a} – {match.score_b}</b>}
                    </div>
                    {hasSideSquads ? (
                      <div className="fixture-squad-grid">
                        {sideSquads.map((squad) => (
                          <section className="fixture-squad" key={squad.key}>
                            <h5>{squad.name}</h5>
                            {squad.photo
                              ? <img className="tournament-fixture-photo" src={squad.photo} alt={`${squad.name} squad for match ${match.match_no}`} />
                              : <div className="fixture-squad-photo-empty">No squad photo added</div>}
                            {squad.players.length
                              ? <ul>{squad.players.map((player, index) => <li key={`${index}-${player}`}>{player}</li>)}</ul>
                              : <p>No players listed for this match.</p>}
                          </section>
                        ))}
                      </div>
                    ) : match.squad_photo_url && (
                      <img className="tournament-fixture-photo" src={match.squad_photo_url} alt={`Squad photo for match ${match.match_no}`} />
                    )}
                  </article>
                  )
                }) : <p className="admin-note">No fixtures yet</p>}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

function adminError(error) {
  return error?.message || 'The database request failed.'
}

function contactRows(value) {
  if (Array.isArray(value)) return value
  if (value && typeof value === 'object') return [value]
  return []
}

function localDateTimeValue(value) {
  if (!value) return ''
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

const emptyMatch = {
  id: null,
  round: 'R64',
  match_no: '1',
  team_a: '',
  team_b: '',
  starts_at: '',
  score_a: '',
  score_b: '',
  winner: '',
  squad_photo_url: '',
  team_a_players: '',
  team_b_players: '',
  team_a_photo_url: '',
  team_b_photo_url: '',
}

export function AdminPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [checking, setChecking] = useState(true)
  const [year, setYear] = useState(null)
  const [teams, setTeams] = useState([])
  const [teamOptions, setTeamOptions] = useState([])
  const [teamSearch, setTeamSearch] = useState('')
  const [fixtures, setFixtures] = useState([])
  const [matchForm, setMatchForm] = useState(emptyMatch)
  const [teamAPhotoFile, setTeamAPhotoFile] = useState(null)
  const [teamBPhotoFile, setTeamBPhotoFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadAdminData = useCallback(async () => {
    const tournamentYear = await fetchYear()
    const [teamResult, matchResult] = await Promise.all([
      (async () => {
        try {
          return await supabase.from('teams')
            .select('id, year, name, status, payment_method, payment_status, created_at, team_contacts(team_id, captain_name, captain_phone, players, pay_method, pay_ref, paid)')
            .eq('year', tournamentYear)
        } catch (error) {
          return { error }
        }
      })(),
      (async () => {
        try {
          return await supabase.from('matches')
            .select('id, year, round, match_no, team_a, team_b, starts_at, score_a, score_b, winner, team_a_players, team_b_players, team_a_photo_url, team_b_photo_url, squad_photo_url:photo_url, a:teams!matches_team_a_fkey(name), b:teams!matches_team_b_fkey(name)')
            .eq('year', tournamentYear)
            .order('round')
            .order('match_no')
        } catch (error) {
          return { error }
        }
      })(),
    ])
    setYear(tournamentYear)
    const errors = []
    if (teamResult.error) {
      errors.push(`Teams: ${adminError(teamResult.error)}`)
    } else {
      const loadedTeams = teamResult.data || []
      setTeams(loadedTeams)
      setTeamOptions(loadedTeams
        .filter((team) => team.status === 'approved')
        .map(({ id, name }) => ({ id, name })))
    }
    if (matchResult.error) {
      errors.push(`Matches: ${adminError(matchResult.error)}`)
    } else {
      setFixtures(matchResult.data || [])
    }
    setError(errors.join(' '))
  }, [])

  const verifyAdmin = useCallback(async () => {
    if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
    const { data: allowed, error: adminError } = await supabase.rpc('is_admin')
    if (adminError) throw adminError
    if (!allowed) {
      await supabase.auth.signOut()
      setAuthorized(false)
      throw new Error('This account is not an administrator.')
    }
    setAuthorized(true)
    await loadAdminData()
  }, [loadAdminData])

  useEffect(() => {
    let active = true
    async function checkSession() {
      try {
        if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
        const { data, error: sessionError } = await supabase.auth.getSession()
        if (sessionError) throw sessionError
        if (data.session) await verifyAdmin()
      } catch (sessionError) {
        if (active) setError(adminError(sessionError))
      } finally {
        if (active) setChecking(false)
      }
    }
    checkSession()
    return () => { active = false }
  }, [verifyAdmin])

  async function login(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!supabase) {
      setError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
      return
    }
    setBusy(true)
    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({ email, password })
      if (loginError) throw loginError
      await verifyAdmin()
    } catch (loginError) {
      setError(adminError(loginError))
    } finally {
      setBusy(false)
      setChecking(false)
    }
  }

  async function logout() {
    setBusy(true)
    setError('')
    try {
      const { error: logoutError } = await supabase.auth.signOut()
      if (logoutError) throw logoutError
      setAuthorized(false)
      setNotice('Signed out.')
    } catch (logoutError) {
      setError(adminError(logoutError))
    } finally {
      setBusy(false)
    }
  }

  async function refresh() {
    setError('')
    try {
      await loadAdminData()
    } catch (refreshError) {
      setError(adminError(refreshError))
    }
  }

  async function updateTeam(teamId, status) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const { error: updateError } = await supabase.from('teams').update({ status }).eq('id', teamId)
      if (updateError) throw updateError
      setNotice(`Team ${status}.`)
      await refresh()
    } catch (updateError) {
      setError(adminError(updateError))
    } finally {
      setBusy(false)
    }
  }

  async function deleteTeam(teamId) {
    if (!window.confirm('Delete this team entry?')) return
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const { error: deleteError } = await supabase.from('teams').delete().eq('id', teamId)
      if (deleteError) throw deleteError
      setNotice('Team deleted.')
      await refresh()
    } catch (deleteError) {
      setError(adminError(deleteError))
    } finally {
      setBusy(false)
    }
  }

  async function updateTeamPayment(teamId, paid) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const { error: paymentError } = await supabase.rpc('admin_set_team_paid', {
        p_team_id: teamId,
        p_paid: paid,
      })
      if (paymentError) throw paymentError
      setNotice(paid ? 'Payment marked as received.' : 'Payment marked as pending.')
      await refresh()
    } catch (paymentError) {
      setError(adminError(paymentError))
    } finally {
      setBusy(false)
    }
  }

  function editMatch(match) {
    setMatchForm({
      ...match,
      starts_at: localDateTimeValue(match.starts_at),
      score_a: match.score_a ?? '',
      score_b: match.score_b ?? '',
      winner: match.winner ?? '',
      team_a: match.team_a ?? '',
      team_b: match.team_b ?? '',
      team_a_players: match.team_a_players ?? '',
      team_b_players: match.team_b_players ?? '',
      team_a_photo_url: match.team_a_photo_url ?? '',
      team_b_photo_url: match.team_b_photo_url ?? '',
    })
    setTeamAPhotoFile(null)
    setTeamBPhotoFile(null)
    setError('')
    setNotice('')
  }

  async function saveMatch(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    const payload = {
      year,
      round: matchForm.round,
      match_no: Number(matchForm.match_no),
      team_a: matchForm.team_a || null,
      team_b: matchForm.team_b || null,
      starts_at: matchForm.starts_at ? new Date(matchForm.starts_at).toISOString() : null,
      score_a: matchForm.score_a === '' ? null : Number(matchForm.score_a),
      score_b: matchForm.score_b === '' ? null : Number(matchForm.score_b),
      winner: matchForm.winner || null,
      team_a_players: matchForm.team_a_players.trim(),
      team_b_players: matchForm.team_b_players.trim(),
      team_a_photo_url: matchForm.team_a_photo_url || null,
      team_b_photo_url: matchForm.team_b_photo_url || null,
    }
    try {
      const uploadSquadPhoto = async (file, side) => {
        if (!file.type.startsWith('image/')) throw new Error('Select an image file.')
        if (file.size > 10 * 1024 * 1024) throw new Error('Photo must be smaller than 10 MB.')
        const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const objectPath = `${year}/match-${matchForm.match_no}-team-${side}-${Date.now()}.${extension}`
        const { error: uploadError } = await supabase.storage
          .from('match-squad-photos')
          .upload(objectPath, file, { contentType: file.type, upsert: true })
        if (uploadError) throw uploadError
        return supabase.storage.from('match-squad-photos').getPublicUrl(objectPath).data.publicUrl
      }

      if (teamAPhotoFile) payload.team_a_photo_url = await uploadSquadPhoto(teamAPhotoFile, 'a')
      if (teamBPhotoFile) payload.team_b_photo_url = await uploadSquadPhoto(teamBPhotoFile, 'b')

      const request = matchForm.id
        ? supabase.from('matches').update(payload).eq('id', matchForm.id)
        : supabase.from('matches').insert(payload)
      const { error: saveError } = await request
      if (saveError) throw saveError
      setNotice(matchForm.id ? 'Match updated.' : 'Match added.')
      setMatchForm(emptyMatch)
      setTeamAPhotoFile(null)
      setTeamBPhotoFile(null)
      await refresh()
    } catch (saveError) {
      setError(adminError(saveError))
    } finally {
      setBusy(false)
    }
  }

  async function deleteMatch(matchId) {
    if (!window.confirm('Delete this match?')) return
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const { error: deleteError } = await supabase.from('matches').delete().eq('id', matchId)
      if (deleteError) throw deleteError
      setNotice('Match deleted.')
      if (matchForm.id === matchId) setMatchForm(emptyMatch)
      if (matchForm.id === matchId) {
        setTeamAPhotoFile(null)
        setTeamBPhotoFile(null)
      }
      await refresh()
    } catch (deleteError) {
      setError(adminError(deleteError))
    } finally {
      setBusy(false)
    }
  }

  const possibleWinners = teamOptions.filter((team) => team.id === matchForm.team_a || team.id === matchForm.team_b)
  const approvedCount = teams.filter((team) => team.status === 'approved').length
  const waitingCount = teams.filter((team) => team.status === 'pending').length
  const normalizedSearch = teamSearch.trim().toLowerCase()
  const filteredTeams = teams.filter((team) => (
    !normalizedSearch
    || team.name.toLowerCase().includes(normalizedSearch)
    || contactRows(team.team_contacts).some((contact) => (contact.captain_name || '').toLowerCase().includes(normalizedSearch))
  ))

  return (
    <main className="admin-page page-wrap">
      <div className="admin-heading">
        <div><span>ATK FC · TOURNAMENT CONTROL</span><h1>ADMIN</h1></div>
        {authorized && <button className="admin-secondary-button" type="button" onClick={logout} disabled={busy}>Sign out</button>}
      </div>
      {error && <p className="admin-message admin-error" role="alert">{error}</p>}
      {notice && <p className="admin-message admin-success" role="status">{notice}</p>}
      {checking ? <p className="admin-note">Checking access…</p> : !authorized ? (
        <form className="admin-login" onSubmit={login}>
          <label className="form-field"><span>EMAIL</span><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label className="form-field"><span>PASSWORD</span><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <button className="button button-gold" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Log in'}</button>
        </form>
      ) : (
        <div className="admin-content">
          <section className="admin-panel">
            <div className="admin-teams-toolbar">
              <div className="admin-teams-title">
                <h2>Teams {year && `· ${year}`}</h2>
                <div className="admin-team-counts">
                  <span>Approved <b>{approvedCount}</b></span>
                  <span>Waiting <b>{waitingCount}</b></span>
                </div>
              </div>
              <div className="admin-team-tools">
                <label className="admin-search">
                  <span className="sr-only">Search team or captain</span>
                  <input type="search" value={teamSearch} onChange={(event) => setTeamSearch(event.target.value)} placeholder="Search team or captain" />
                </label>
                <button className="admin-secondary-button" type="button" onClick={refresh}>Refresh</button>
              </div>
            </div>
            {filteredTeams.length ? filteredTeams.map((team) => {
              const status = ['approved', 'rejected'].includes(team.status) ? team.status : 'pending'
              const statusLabel = status === 'pending' ? 'Waiting' : status === 'approved' ? 'Approved' : 'Rejected'
              const contacts = contactRows(team.team_contacts)
              const paymentMethod = contacts[0]?.pay_method || team.payment_method
              const isPaid = contacts[0]?.paid ?? team.payment_status === 'paid'
              const paymentRef = contacts[0]?.pay_ref
              const paymentUnrecorded = team.payment_method === 'unspecified'
                && team.payment_status === 'unrecorded'
                && !contacts[0]?.paid
                && !paymentRef
              const paymentStatus = isPaid ? 'Paid' : paymentUnrecorded ? 'Not recorded' : 'Pending'
              const players = contacts.flatMap((contact) => (contact.players || '').split('\n').map((player) => player.trim()).filter(Boolean))
              return (
                <article className="admin-team" key={team.id}>
                  <div className="admin-team-info">
                    <span className="team-letter-badge">{(team.name || 'T').charAt(0).toUpperCase()}</span>
                    <div className="admin-team-details">
                      <div className="admin-team-name-row">
                        <strong>{team.name}</strong>
                        <span className={`admin-team-status status-${status}`}>{statusLabel}</span>
                        <span className="admin-team-payment">{paymentUnrecorded ? 'Payment unrecorded' : paymentMethod === 'online' ? `UPI${paymentRef ? ` · Ref ${paymentRef}` : ''}` : paymentMethod === 'card' ? 'Card' : paymentMethod === 'cash' ? 'Cash' : 'Payment unrecorded'} · ₹{teamEntryFee} · {paymentStatus}</span>
                      </div>
                      {contacts.map((contact, contactIndex) => (
                        <div className="admin-team-contact" key={`${contact.team_id}-${contactIndex}`}>
                          <span>Captain · <b>{contact.captain_name}</b></span>
                          {contact.captain_phone && <a href={`tel:${contact.captain_phone.replace(/[^\d+]/g, '')}`}>{contact.captain_phone}</a>}
                        </div>
                      ))}
                      {players.length > 0 && (
                        <div className="admin-team-players">
                          {players.map((player, index) => <span key={`${index}-${player}`}>{player}</span>)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="admin-actions">
                    {status !== 'approved' && <button type="button" onClick={() => updateTeam(team.id, 'approved')} disabled={busy}>Approve</button>}
                    {status !== 'rejected' && <button type="button" onClick={() => updateTeam(team.id, 'rejected')} disabled={busy}>Reject</button>}
                    <button type="button" onClick={() => updateTeamPayment(team.id, !isPaid)} disabled={busy}>{isPaid ? 'Mark unpaid' : 'Mark paid'}</button>
                    <button type="button" onClick={() => deleteTeam(team.id)} disabled={busy}>Delete</button>
                  </div>
                </article>
              )
            }) : <p className="admin-note">{normalizedSearch ? 'No matching teams.' : 'No teams entered for this year.'}</p>}
          </section>

          <section className="admin-panel">
            <div className="admin-panel-heading">
              <h2>WhatsApp controls</h2>
            </div>
            <p className="admin-note">From the configured admin WhatsApp number: NEW, TEAMS, TEAM &lt;id&gt;, APPROVE &lt;id&gt;, REJECT &lt;id&gt;, DELETE &lt;id&gt; (confirm when prompted), PAID &lt;id&gt;, MATCHES, SCORE R64-1 2-1, or CLEAR R64-1. Send each team photo with caption R64-1 A or R64-1 B.</p>
          </section>

          <section className="admin-panel">
            <div className="admin-panel-heading"><h2>Fixtures &amp; results</h2></div>
            <form className="admin-match-form" onSubmit={saveMatch}>
              <label className="form-field"><span>ROUND</span><select value={matchForm.round} onChange={(event) => setMatchForm({ ...matchForm, round: event.target.value })}>{rounds.map(([code, label]) => <option value={code} key={code}>{label}</option>)}</select></label>
              <label className="form-field"><span>MATCH NO</span><input type="number" min="1" value={matchForm.match_no} onChange={(event) => setMatchForm({ ...matchForm, match_no: event.target.value })} required /></label>
              <label className="form-field"><span>TEAM A</span><select value={matchForm.team_a} onChange={(event) => { setMatchForm({ ...matchForm, team_a: event.target.value, winner: '', team_a_players: '', team_a_photo_url: '' }); setTeamAPhotoFile(null) }}><option value="">TBD</option>{teamOptions.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
              <label className="form-field"><span>TEAM B</span><select value={matchForm.team_b} onChange={(event) => { setMatchForm({ ...matchForm, team_b: event.target.value, winner: '', team_b_players: '', team_b_photo_url: '' }); setTeamBPhotoFile(null) }}><option value="">TBD</option>{teamOptions.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
              <label className="form-field"><span>DATE &amp; TIME</span><input type="datetime-local" value={matchForm.starts_at} onChange={(event) => setMatchForm({ ...matchForm, starts_at: event.target.value })} /></label>
              <label className="form-field"><span>TEAM A SCORE</span><input type="number" min="0" value={matchForm.score_a} onChange={(event) => setMatchForm({ ...matchForm, score_a: event.target.value })} /></label>
              <label className="form-field"><span>TEAM B SCORE</span><input type="number" min="0" value={matchForm.score_b} onChange={(event) => setMatchForm({ ...matchForm, score_b: event.target.value })} disabled={!matchForm.team_b} /></label>
              <label className="form-field"><span>WINNER</span><select value={matchForm.winner} onChange={(event) => setMatchForm({ ...matchForm, winner: event.target.value })}><option value="">No winner yet</option>{possibleWinners.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
              <div className="admin-match-squads">
                <div className="admin-match-squad">
                  <label className="form-field"><span>TEAM A PLAYERS (one per line)</span><textarea rows={5} placeholder="Enter this match’s Team A lineup" value={matchForm.team_a_players} onChange={(event) => setMatchForm({ ...matchForm, team_a_players: event.target.value })} disabled={!matchForm.team_a} /></label>
                  <label className="form-field"><span>TEAM A SQUAD PHOTO</span><input type="file" accept="image/*" onChange={(event) => setTeamAPhotoFile(event.target.files?.[0] || null)} disabled={!matchForm.team_a} /></label>
                  {matchForm.team_a_photo_url && <img className="admin-match-photo-preview" src={matchForm.team_a_photo_url} alt="Current Team A match squad" />}
                  {teamAPhotoFile && <small>New photo: {teamAPhotoFile.name}</small>}
                </div>
                <div className="admin-match-squad">
                  <label className="form-field"><span>TEAM B PLAYERS (one per line)</span><textarea rows={5} placeholder="Enter this match’s Team B lineup" value={matchForm.team_b_players} onChange={(event) => setMatchForm({ ...matchForm, team_b_players: event.target.value })} disabled={!matchForm.team_b} /></label>
                  <label className="form-field"><span>TEAM B SQUAD PHOTO</span><input type="file" accept="image/*" onChange={(event) => setTeamBPhotoFile(event.target.files?.[0] || null)} disabled={!matchForm.team_b} /></label>
                  {matchForm.team_b_photo_url && <img className="admin-match-photo-preview" src={matchForm.team_b_photo_url} alt="Current Team B match squad" />}
                  {teamBPhotoFile && <small>New photo: {teamBPhotoFile.name}</small>}
                </div>
              </div>
              <div className="admin-match-actions"><button className="button button-gold" type="submit" disabled={busy}>{matchForm.id ? 'Save match' : 'Add match'}</button>{matchForm.id && <button className="admin-secondary-button" type="button" onClick={() => { setMatchForm(emptyMatch); setTeamAPhotoFile(null); setTeamBPhotoFile(null) }}>Cancel edit</button>}</div>
            </form>
            {fixtures.length ? fixtures.map((match) => (
              <article className="admin-match" key={match.id}>
                <span>{match.round} · Match {match.match_no}</span>
                <strong>{match.a?.name || 'TBD'} vs {match.b?.name || 'TBD'}</strong>
                <span>{match.score_a ?? '–'} : {match.score_b ?? '–'} {match.starts_at && `· ${indiaDateTime.format(new Date(match.starts_at))} IST`}</span>
                <div className="admin-actions"><button type="button" onClick={() => editMatch(match)}>Edit</button><button type="button" onClick={() => deleteMatch(match.id)} disabled={busy}>Delete</button></div>
              </article>
            )) : <p className="admin-note">No matches entered for this year.</p>}
          </section>
        </div>
      )}
    </main>
  )
}
