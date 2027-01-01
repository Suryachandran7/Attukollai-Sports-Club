import { useCallback, useEffect, useRef, useState } from 'react'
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

function databaseMessage(error) {
  if (error?.code === '23505') return 'Team name already taken'
  if (error?.code === '23514') return 'Please check your details'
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
  const [playerFields, setPlayerFields] = useState([0, 1, 2])
  const nextPlayerId = useRef(3)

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
    const playerNames = formData.getAll('playerName').map((name) => name.trim())
    setSubmitting(true)
    try {
      const { error: submitError } = await supabase.rpc('register_team', {
        p_name: formData.get('teamName').trim(),
        p_captain: formData.get('captainName').trim(),
        p_phone: formData.get('captainPhone').trim(),
        p_players: playerNames.join('\n'),
      })
      if (submitError) throw submitError
      setMessage('Entry received')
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
        <label className="form-field">
          <span>TEAM NAME <b>*</b></span>
          <input name="teamName" placeholder="Team name" required />
        </label>
        <label className="form-field">
          <span>CAPTAIN NAME <b>*</b></span>
          <input name="captainName" placeholder="Captain name" autoComplete="name" required />
        </label>
        <label className="form-field">
          <span>CAPTAIN PHONE <b>*</b></span>
          <input name="captainPhone" type="tel" inputMode="tel" minLength={7} maxLength={20} placeholder="Captain phone" autoComplete="tel" required />
        </label>
        <div className="tournament-player-list">
          <span>PLAYER NAMES <b>*</b></span>
          <div className="tournament-player-fields">
            {playerFields.map((fieldId, index) => (
              <div className="tournament-player-input" key={fieldId}>
                <label className="form-field">
                  <span>PLAYER {index + 1} <b>*</b></span>
                  <input name="playerName" maxLength={40} placeholder={`Player ${index + 1}`} required />
                </label>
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
          </div>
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
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="form-success" role="status">{message}</p>}
        <button className="button button-gold tournament-submit" type="submit" disabled={submitting}>
          {submitting ? 'SENDING…' : 'REGISTER YOUR TEAM'}
        </button>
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
              return (
                <article className="registered-team-card" key={team.id || `${team.team_name}-${index}`}>
                  <header className="registered-team-card-heading">
                    <span className="team-letter-badge">{(team.team_name || 'T').charAt(0).toUpperCase()}</span>
                    <div>
                      <strong>{team.team_name}</strong>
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
          .select('id, year, round, match_no, team_a, team_b, starts_at, score_a, score_b, winner, squad_photo_url, a:teams!matches_team_a_fkey(name), b:teams!matches_team_b_fkey(name)')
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
                {roundFixtures.length ? roundFixtures.map((match) => (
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
                    {match.squad_photo_url && (
                      <img className="tournament-fixture-photo" src={match.squad_photo_url} alt={`Squad photo for match ${match.match_no}`} />
                    )}
                  </article>
                )) : <p className="admin-note">No fixtures yet</p>}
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
  const [squadPhotoFile, setSquadPhotoFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadAdminData = useCallback(async () => {
    const tournamentYear = await fetchYear()
    const [teamResult, matchResult] = await Promise.all([
      (async () => {
        try {
          return await supabase.from('teams')
            .select('id, year, name, status, created_at, team_contacts(team_id, captain_name, captain_phone, players)')
            .eq('year', tournamentYear)
        } catch (error) {
          return { error }
        }
      })(),
      (async () => {
        try {
          return await supabase.from('matches')
            .select('id, year, round, match_no, team_a, team_b, starts_at, score_a, score_b, winner, squad_photo_url, a:teams!matches_team_a_fkey(name), b:teams!matches_team_b_fkey(name)')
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
      setTeamOptions(loadedTeams.map(({ id, name }) => ({ id, name })))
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

  function editMatch(match) {
    setMatchForm({
      ...match,
      starts_at: localDateTimeValue(match.starts_at),
      score_a: match.score_a ?? '',
      score_b: match.score_b ?? '',
      winner: match.winner ?? '',
      team_a: match.team_a ?? '',
      team_b: match.team_b ?? '',
      squad_photo_url: match.squad_photo_url ?? '',
    })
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
      squad_photo_url: matchForm.squad_photo_url || null,
    }
    try {
      if (squadPhotoFile) {
        if (!squadPhotoFile.type.startsWith('image/')) throw new Error('Select an image file.')
        if (squadPhotoFile.size > 10 * 1024 * 1024) throw new Error('Photo must be smaller than 10 MB.')
        const extension = squadPhotoFile.name.split('.').pop()?.toLowerCase() || 'jpg'
        const objectPath = `${year}/match-${matchForm.match_no}-${Date.now()}.${extension}`
        const { error: uploadError } = await supabase.storage
          .from('match-squad-photos')
          .upload(objectPath, squadPhotoFile, { contentType: squadPhotoFile.type, upsert: true })
        if (uploadError) throw uploadError
        payload.squad_photo_url = supabase.storage.from('match-squad-photos').getPublicUrl(objectPath).data.publicUrl
      }
      const request = matchForm.id
        ? supabase.from('matches').update(payload).eq('id', matchForm.id)
        : supabase.from('matches').insert(payload)
      const { error: saveError } = await request
      if (saveError) throw saveError
      setNotice(matchForm.id ? 'Match updated.' : 'Match added.')
      setMatchForm(emptyMatch)
      setSquadPhotoFile(null)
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
      if (matchForm.id === matchId) setSquadPhotoFile(null)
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
              const players = contacts.flatMap((contact) => (contact.players || '').split('\n').map((player) => player.trim()).filter(Boolean))
              return (
                <article className="admin-team" key={team.id}>
                  <div className="admin-team-info">
                    <span className="team-letter-badge">{(team.name || 'T').charAt(0).toUpperCase()}</span>
                    <div className="admin-team-details">
                      <div className="admin-team-name-row">
                        <strong>{team.name}</strong>
                        <span className={`admin-team-status status-${status}`}>{statusLabel}</span>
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
                    <button type="button" onClick={() => deleteTeam(team.id)} disabled={busy}>Delete</button>
                  </div>
                </article>
              )
            }) : <p className="admin-note">{normalizedSearch ? 'No matching teams.' : 'No teams entered for this year.'}</p>}
          </section>

          <section className="admin-panel">
            <div className="admin-panel-heading"><h2>Fixtures &amp; results</h2></div>
            <form className="admin-match-form" onSubmit={saveMatch}>
              <label className="form-field"><span>ROUND</span><select value={matchForm.round} onChange={(event) => setMatchForm({ ...matchForm, round: event.target.value })}>{rounds.map(([code, label]) => <option value={code} key={code}>{label}</option>)}</select></label>
              <label className="form-field"><span>MATCH NO</span><input type="number" min="1" value={matchForm.match_no} onChange={(event) => setMatchForm({ ...matchForm, match_no: event.target.value })} required /></label>
              <label className="form-field"><span>TEAM A</span><select value={matchForm.team_a} onChange={(event) => setMatchForm({ ...matchForm, team_a: event.target.value, winner: '' })}><option value="">TBD</option>{teamOptions.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
              <label className="form-field"><span>TEAM B</span><select value={matchForm.team_b} onChange={(event) => setMatchForm({ ...matchForm, team_b: event.target.value, winner: '' })}><option value="">TBD</option>{teamOptions.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
              <label className="form-field"><span>DATE &amp; TIME</span><input type="datetime-local" value={matchForm.starts_at} onChange={(event) => setMatchForm({ ...matchForm, starts_at: event.target.value })} /></label>
              <label className="form-field"><span>TEAM A SCORE</span><input type="number" min="0" value={matchForm.score_a} onChange={(event) => setMatchForm({ ...matchForm, score_a: event.target.value })} /></label>
              <label className="form-field"><span>TEAM B SCORE</span><input type="number" min="0" value={matchForm.score_b} onChange={(event) => setMatchForm({ ...matchForm, score_b: event.target.value })} disabled={!matchForm.team_b} /></label>
              <label className="form-field"><span>WINNER</span><select value={matchForm.winner} onChange={(event) => setMatchForm({ ...matchForm, winner: event.target.value })}><option value="">No winner yet</option>{possibleWinners.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
              <label className="form-field"><span>MATCH SQUAD PHOTO</span><input type="file" accept="image/*" onChange={(event) => setSquadPhotoFile(event.target.files?.[0] || null)} /></label>
              {matchForm.squad_photo_url && <img className="admin-match-photo-preview" src={matchForm.squad_photo_url} alt="Current match squad" />}
              <div className="admin-match-actions"><button className="button button-gold" type="submit" disabled={busy}>{matchForm.id ? 'Save match' : 'Add match'}</button>{matchForm.id && <button className="admin-secondary-button" type="button" onClick={() => { setMatchForm(emptyMatch); setSquadPhotoFile(null) }}>Cancel edit</button>}</div>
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
