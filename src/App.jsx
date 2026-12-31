import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useReducedMotion,
} from 'framer-motion'
import { clubStats, gallery, matches, news, players, siteConfig, sponsors } from './data.js'

const Crest3D = lazy(() => import('./Crest3D.jsx'))
const positions = ['All', 'Goalkeeper', 'Defender', 'Midfielder', 'Forward']
const hasMatches = matches.fixtures.length + matches.results.length + matches.table.length > 0
const hasContact = Boolean(siteConfig.phone || siteConfig.groundAddress || siteConfig.whatsapp || siteConfig.instagram)
const navItems = [
  ['Tournament', '#tournament'],
  ['Matches', '#matches', hasMatches],
  ['Squad', '#squad', players.length > 0],
  ['News', '#news', news.length > 0],
  ['Gallery', '#gallery'],
  ['Join', '#join'],
  ['Contact', '#contact', hasContact],
].filter(([, , visible]) => visible !== false).map(([label, href]) => [label, href])

function Arrow({ diagonal = false }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="icon" fill="none" stroke="currentColor" strokeWidth="1.6">
      {diagonal ? <path d="M5 15 15 5M6 5h9v9" /> : <path d="M3 10h13m-5-5 5 5-5 5" />}
    </svg>
  )
}

function CrestCrop() {
  return <img className="crest-image" src="/images/atk-fc-logo.png" alt="ATK FC crest" />
}

function Reveal({ children, className = '', delay = 0, ...props }) {
  const reduceMotion = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: reduceMotion ? 0 : 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
      {...props}
    >
      {children}
    </motion.div>
  )
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <header className="site-header">
      <a className="brand" href="#home" aria-label="ATK FC home">
        <CrestCrop />
        <span className="brand-copy"><strong>ATK FC</strong></span>
      </a>
      <button
        type="button"
        className={`menu-toggle ${menuOpen ? 'is-open' : ''}`}
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        aria-controls="main-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span /><span />
      </button>
      <nav className={`site-nav ${menuOpen ? 'is-open' : ''}`} id="main-navigation" aria-label="Main navigation">
        {navItems.map(([label, href]) => (
          <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a>
        ))}
        <a className="nav-cta" href="#join" onClick={() => setMenuOpen(false)}>JOIN THE CLUB <Arrow diagonal /></a>
      </nav>
    </header>
  )
}

function Countdown({ dateTime }) {
  const [remaining, setRemaining] = useState(null)

  useEffect(() => {
    const targetTime = new Date(dateTime).getTime()
    if (!Number.isFinite(targetTime) || targetTime <= Date.now()) return undefined
    const update = () => setRemaining(Math.max(0, targetTime - Date.now()))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [dateTime])

  if (remaining === null) return null

  const values = [
        Math.floor(remaining / 86400000),
        Math.floor((remaining % 86400000) / 3600000),
        Math.floor((remaining % 3600000) / 60000),
      ].map((item) => String(item).padStart(2, '0'))

  return (
    <div className="countdown" aria-label="Countdown to the next match">
      {values.map((value, index) => (
        <div key={index}>
          <strong>{value}</strong>
          <span>{['Days', 'Hours', 'Mins'][index]}</span>
        </div>
      ))}
    </div>
  )
}

function Hero() {
  const reduceMotion = useReducedMotion()

  return (
    <section className="hero" id="home">
      <div className="hero-inner page-wrap">
        <motion.h1
          className="hero-title"
          initial={reduceMotion ? false : { opacity: 0, y: 70 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.85, ease: 'easeOut' }}
        >
          <span className="hero-title-kicker">PLAY WITH</span>
          <span className="hero-title-word">PRIDE</span>
        </motion.h1>
        <div className="hero-artwork">
          <div className="hero-crest-column" aria-hidden="true">
            <div className="hero-crest-frame">
              <Suspense fallback={<img className="crest-3d-fallback" src="/images/atk-fc-logo.png" alt="" />}>
                <Crest3D reduceMotion={reduceMotion} />
              </Suspense>
            </div>
          </div>
        </div>
        <div className="hero-side hero-side-left">
          <span>/01</span>
          <p>The home of ATK FC. Meet the squad, explore the gallery, and register for trials.</p>
          <div className="hero-actions">
            <a className="button button-gold" href="#join">Join the club <Arrow diagonal /></a>
            <a className="button button-tournament" href="#tournament">3s Tournament <Arrow diagonal /></a>
            {hasMatches && <a className="button button-glass" href="#matches">View fixtures <Arrow /></a>}
          </div>
        </div>
        <div className="hero-side hero-side-right">
          <span>/02</span>
          <p>Football from {siteConfig.city}, since {siteConfig.foundedYear}.</p>
        </div>
      </div>
    </section>
  )
}

function TournamentSection() {
  const [error, setError] = useState('')
  const tournament = siteConfig.tournament
  const detailItems = [
    ['Dates', tournament.dates],
    ['Ground', tournament.ground],
    ['Entry fee', tournament.entryFee],
  ].filter(([, value]) => Boolean(value))
  const rounds = [
    ['Round of 64', '32 matches'],
    ['Round of 32', '16 matches'],
    ['Round of 16', '8 matches'],
    ['Quarter-finals', '4 matches'],
    ['Semi-finals', '2 matches'],
    ['3rd place', '1 match'],
    ['Final', '1 match'],
  ]
  const trophies = [
    ['1st', 'CHAMPIONS'],
    ['2nd', 'RUNNERS-UP'],
    ['3rd', 'THIRD PLACE'],
    ['4th', 'FOURTH PLACE'],
  ]

  function handleSubmit(event) {
    event.preventDefault()
    const whatsapp = tournament.whatsapp.replace(/\D/g, '')
    const form = new FormData(event.currentTarget)
    const captainPhone = form.get('captainPhone')
    const captainDigits = captainPhone.replace(/\D/g, '')
    if (captainDigits.length < 7 || captainDigits.length > 15) {
      setError('Enter a valid captain phone number with 7 to 15 digits.')
      return
    }
    if (whatsapp.length < 7) {
      setError('The tournament WhatsApp number is not set yet. Add it in src/data.js.')
      return
    }
    const message = [
      'Hello ATK FC, we would like to register a team for the 3s Tournament.',
      '',
      `Team name: ${form.get('teamName')}`,
      `Captain name: ${form.get('captainName')}`,
      `Captain phone: ${captainPhone}`,
      `Player names:\n${form.get('players')}`,
    ]
    window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(message.join('\n'))}`, '_blank', 'noopener,noreferrer')
    setError('')
  }

  return (
    <section className="tournament-section" id="tournament">
      <div className="page-wrap tournament-inner">
        <Reveal className="tournament-heading">
          <span>EVERY JANUARY</span>
          <h2>ATK FC 3s<br />TOURNAMENT</h2>
          <p>64 teams. 3 days. Day and night knockout football.</p>
        </Reveal>

        {detailItems.length > 0 && (
          <Reveal className="tournament-details" delay={0.05}>
            {detailItems.map(([label, value]) => (
              <div key={label}><span>{label}</span><strong>{value}</strong></div>
            ))}
          </Reveal>
        )}

        <Reveal className="tournament-boxes" delay={0.08}>
          {[
            ['64', 'Teams'],
            ['3', 'Days, Friday to Sunday'],
            ['Day + Night', 'Matches'],
            ['Knockout', 'Win to move on'],
          ].map(([value, label]) => (
            <article key={label}>
              <strong>{value}</strong>
              <span>{label}</span>
            </article>
          ))}
        </Reveal>

        <div className="tournament-road">
          <Reveal className="tournament-subtitle">
            <span>THE FORMAT</span>
            <h3>ROAD TO THE TROPHY</h3>
          </Reveal>
          <Reveal className="round-list" delay={0.08}>
            {rounds.map(([round, matchesCount]) => (
              <article className="round-card" key={round}>
                <span>{matchesCount}</span>
                <strong>{round}</strong>
              </article>
            ))}
          </Reveal>
        </div>

        <Reveal className="trophy-heading" delay={0.05}>
          <span>THE PRIZES</span>
          <h3>TROPHIES</h3>
        </Reveal>
        <Reveal className="trophy-grid" delay={0.08}>
          {trophies.map(([place, label]) => (
            <article className={`trophy-card ${place === '1st' ? 'trophy-first' : ''}`} key={place}>
              <span>{place}</span>
              <strong>{label}</strong>
              {place === '1st' && <i aria-hidden="true">★</i>}
            </article>
          ))}
        </Reveal>

        <Reveal className="tournament-register" delay={0.08}>
          <div className="tournament-register-copy">
            <span>TEAM ENTRY</span>
            <h3>REGISTER<br />YOUR TEAM</h3>
          </div>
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
            <label className="form-field tournament-player-list">
              <span>PLAYER NAMES <b>*</b></span>
              <textarea name="players" placeholder="One player name per line" rows={5} required />
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-gold tournament-submit" type="submit">
              REGISTER YOUR TEAM <Arrow diagonal />
            </button>
          </form>
        </Reveal>
      </div>
    </section>
  )
}

function MatchStrip() {
  const nextMatch = siteConfig.nextMatch
  const matchDetails = [nextMatch.dateTime, nextMatch.ground].filter(Boolean).join(' · ')
  return (
    <div className="match-strip page-wrap">
      <div className="match-strip-card">
        <div className="match-summary">
          <span className="match-kicker">NEXT MATCH</span>
          {nextMatch.opponent
            ? <strong>ATK FC <i>VS</i> {nextMatch.opponent}</strong>
            : <strong>Next match coming soon</strong>}
          {matchDetails && <span>{matchDetails}</span>}
        </div>
        {nextMatch.dateTime && <div className="strip-countdown"><Countdown dateTime={nextMatch.dateTime} /></div>}
      </div>
    </div>
  )
}

function ResultsTicker() {
  if (!matches.results.length) return null
  const text = matches.results.map((match) => (
    [match.home === false ? match.opponent : 'ATK FC', match.score, match.home === false ? 'ATK FC' : match.opponent]
      .filter(Boolean)
      .join(' ')
  )).filter(Boolean).join(' ◆ ')
  if (!text) return null

  return (
    <div className="ticker" aria-label="Latest results">
      <div className="ticker-track">
        <span>{text}</span>
        <span aria-hidden="true">{text}</span>
      </div>
    </div>
  )
}

function SectionTitle({ title, action }) {
  return (
    <Reveal className="section-title-wrap">
      <h2>{title}</h2>
      {action && <div className="section-title-action">{action}</div>}
    </Reveal>
  )
}

function MatchCentre() {
  const tabs = [
    ['fixtures', 'Fixtures'],
    ['results', 'Results'],
    ['table', 'Points Table'],
  ].filter(([tab]) => matches[tab].length > 0)
  const [activeTab, setActiveTab] = useState(tabs[0]?.[0] ?? 'fixtures')
  if (!tabs.length) return null

  const tabContent = {
    fixtures: matches.fixtures,
    results: matches.results,
    table: matches.table,
  }[activeTab]

  return (
    <section className="section matches-section" id="matches">
      <div className="page-wrap">
        <SectionTitle title="MATCHDAY" action={(
          <div className="match-tabs" role="tablist" aria-label="Match information">
          {tabs.map(([tab, label]) => (
            <button
              key={tab}
              className={activeTab === tab ? 'active' : ''}
              id={`matches-${tab}`}
              role="tab"
              aria-selected={activeTab === tab}
              aria-controls="match-panel"
              type="button"
              onClick={() => setActiveTab(tab)}
            >
              {label}
            </button>
          ))}
          </div>
        )} />
        <div className="match-panel" id="match-panel" role="tabpanel" aria-labelledby={`matches-${activeTab}`}>
          {activeTab === 'table' ? (
            <div className="points-table">
              <div className="table-head"><span>POS</span><span>CLUB</span><span>P</span><span>W</span><span>D</span><span>L</span><span>PTS</span></div>
              {matches.table.map((row) => (
                <div className="table-row" key={row.position}><span>{row.position}</span><strong>{row.team}</strong><span>{row.played}</span><span>{row.won}</span><span>{row.drawn}</span><span>{row.lost}</span><b>{row.points}</b></div>
              ))}
            </div>
          ) : (
            <div className="fixture-grid">
              {tabContent.map((match, index) => {
                const teams = match.home === false
                  ? [match.opponent, 'ATK FC']
                  : ['ATK FC', match.opponent]
                const time = [match.date, match.kickoff].filter(Boolean).join(' · ')
                const metadata = [match.competition, match.venue].filter(Boolean)

                return (
                <Reveal className="fixture-card" key={`${match.date}-${match.opponent}-${index}`} delay={index * 0.05}>
                  {(time || typeof match.home === 'boolean') && <div className="fixture-topline">{time && <span>{time}</span>}{typeof match.home === 'boolean' && <strong>{match.home ? 'HOME' : 'AWAY'}</strong>}</div>}
                  <div className="fixture-teams">
                    {teams.filter(Boolean).map((team) => <span className={team === 'ATK FC' ? '' : 'fixture-opponent'} key={team}>{team}</span>)}
                    {activeTab === 'results' && match.score && <b>{match.score}</b>}
                  </div>
                  {metadata.length > 0 && <div className="fixture-meta">{metadata.join(' · ')}</div>}
                </Reveal>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function Squad() {
  const [position, setPosition] = useState('All')
  const [openCard, setOpenCard] = useState(null)
  const reduceMotion = useReducedMotion()
  const data = players
  const shownPlayers = useMemo(
    () => data.filter((player) => position === 'All' || player.position === position),
    [data, position],
  )
  const jerseyGroups = useMemo(() => {
    const groups = ['blue', 'red'].map((color) => ({
      color,
      label: `${color.toUpperCase()} JERSEY`,
      players: shownPlayers.filter((player) => player.jerseyColor === color),
    })).filter((group) => group.players.length)
    const ungroupedPlayers = shownPlayers.filter((player) => !['blue', 'red'].includes(player.jerseyColor))
    if (ungroupedPlayers.length) groups.push({ color: 'other', label: 'SQUAD', players: ungroupedPlayers })
    return groups
  }, [shownPlayers])
  const positionFilters = [
    ['Goalkeepers', 'Goalkeeper'],
    ['Outfielders', 'Outfield'],
    ['Defenders', 'Defender'],
    ['Midfielders', 'Midfielder'],
    ['Forwards', 'Forward'],
  ]
  const filters = [
    ['All', 'All'],
    ...positionFilters.filter(([, filterPosition]) => data.some((player) => player.position === filterPosition)),
  ]
  if (!data.length) return null

  return (
    <section className="section squad-section" id="squad">
      <div className="page-wrap">
        <SectionTitle title="THE SQUAD" action={(
          <div className="squad-filters" aria-label="Filter squad by position">
            {filters.map(([label, value]) => (
              <button className={position === value ? 'active' : ''} key={value} type="button" onClick={() => { setPosition(value); setOpenCard(null) }}>
                {label}
              </button>
            ))}
          </div>
        )} />
        {jerseyGroups.map((group) => (
          <div className="squad-jersey-group" key={group.color}>
            <h3 className="squad-jersey-heading">{group.label}</h3>
            <div className="squad-grid">
              {group.players.map((player, index) => {
                const playerKey = `${player.name}-${player.position}-${data.indexOf(player)}`
                return (
                  <motion.button
                    type="button"
                    className={`player-card ${openCard === playerKey ? 'is-expanded' : ''}`}
                    key={playerKey}
                    onClick={() => setOpenCard(openCard === playerKey ? null : playerKey)}
                    onMouseLeave={() => setOpenCard(null)}
                    onMouseEnter={() => setOpenCard(playerKey)}
                    whileHover={reduceMotion ? undefined : { y: -7, rotateX: -1.5, rotateY: index % 2 ? 1 : -1, transition: { duration: 0.22 } }}
                    aria-expanded={openCard === playerKey}
                  >
                    <span className="player-photo-slot">
                      {player.photo && <img src={player.photo} alt="" loading="lazy" decoding="async" />}
                    </span>
                    <span className="player-info">
                      {player.number && <strong className="player-number">{player.number}</strong>}
                      <span>
                        <b>{player.name}</b>
                        {player.position && !player.position.startsWith('[') && <small>{player.position}</small>}
                      </span>
                    </span>
                    {player.stats && (
                      <span className="player-stat-panel">
                        <strong>{player.stats}</strong>
                      </span>
                    )}
                  </motion.button>
                )
              })}
            </div>
          </div>
        ))}
        <Reveal className="squad-footnote">
          <span>5-A-SIDE · FIVE PLAYERS ON PITCH</span>
          <a href="#join">INTERESTED IN JOINING? <Arrow diagonal /></a>
        </Reveal>
      </div>
    </section>
  )
}

function CountUp({ value }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  const [display, setDisplay] = useState('0')

  useEffect(() => {
    if (!inView || typeof value !== 'number') return undefined
    const controls = animate(0, value, {
      duration: 1.6,
      ease: 'easeOut',
      onUpdate: (latest) => setDisplay(String(Math.round(latest))),
    })
    return () => controls.stop()
  }, [inView, value])

  return <strong ref={ref}>{display}</strong>
}

function ClubStory() {
  return (
    <section className="story-section" id="story">
      <div className="page-wrap story-inner">
        <Reveal className="story-copy">
          <h2>ONE BADGE.<br />ONE FAMILY.</h2>
          <p>ATK FC is based in {siteConfig.city}.</p>
        </Reveal>
        <Reveal className="story-stats" delay={0.12}>
          <div className="story-stat">
            <CountUp value={clubStats.founded} />
            <span>FOUNDED</span>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function NewsSection() {
  if (!news.length) return null

  return (
    <section className="section news-section" id="news">
      <div className="page-wrap">
        <SectionTitle title="CLUB NEWS" />
        <div className="news-layout">
          {news.map((article, index) => (
            <Reveal className={`news-card news-card-${index + 1}`} key={`${article.title}-${index}`} delay={index * .06}>
              {article.image && (
                <div className="news-photo">
                  <img src={article.image} alt="" loading="lazy" decoding="async" />
                </div>
              )}
              <div className="news-copy">
                {article.category && <span className="news-category">{article.category}</span>}
                <h3>{article.title}</h3>
                {article.excerpt && <p>{article.excerpt}</p>}
                {article.date && <span className="news-date">{article.date}</span>}
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

function GallerySection() {
  const [selectedIndex, setSelectedIndex] = useState(null)
  const reduceMotion = useReducedMotion()
  const items = useMemo(
    () => [...gallery].sort((a, b) => Number(b.type === 'video') - Number(a.type === 'video')),
    [],
  )
  const selected = selectedIndex === null ? null : items[selectedIndex]
  if (!items.length) return null

  useEffect(() => {
    if (selectedIndex === null) return undefined
    const close = (event) => {
      if (event.key === 'Escape') setSelectedIndex(null)
      if (event.key === 'ArrowRight') setSelectedIndex((index) => (index + 1) % items.length)
      if (event.key === 'ArrowLeft') setSelectedIndex((index) => (index - 1 + items.length) % items.length)
    }
    document.addEventListener('keydown', close)
    document.body.classList.add('modal-open')
    return () => {
      document.removeEventListener('keydown', close)
      document.body.classList.remove('modal-open')
    }
  }, [items.length, selectedIndex])

  return (
    <section className="section gallery-section" id="gallery">
      <div className="gallery-layout">
        <h2 className="gallery-heading">ATK FC GALLERY</h2>
        <div className="gallery-mosaic">
          {items.map((item, index) => (
            <motion.button
              key={item.src}
              className={`gallery-photo ${item.type === 'video' ? 'gallery-video' : ''}`}
              type="button"
              onClick={() => setSelectedIndex(index)}
              whileHover={reduceMotion ? undefined : { scale: 1.025 }}
              aria-label={`View ${item.type}: ${item.alt}`}
            >
              <img src={item.type === 'video' ? item.poster : item.src} alt="" loading="lazy" decoding="async" />
              {item.type === 'video' && <span className="gallery-play-mark" aria-hidden="true">▶</span>}
            </motion.button>
          ))}
        </div>
      </div>
      <AnimatePresence>
        {selected && (
          <motion.div
            className="lightbox"
            role="presentation"
            onClick={() => setSelectedIndex(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
          >
            <motion.div
              className="lightbox-content"
              role="dialog"
              aria-modal="true"
              aria-label={`Gallery viewer: ${selected.alt}`}
              onClick={(event) => event.stopPropagation()}
              initial={reduceMotion ? false : { scale: 0.96, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.98, y: 8 }}
            >
              <button className="lightbox-close" onClick={() => setSelectedIndex(null)} type="button" aria-label="Close gallery">×</button>
              <button className="lightbox-nav lightbox-previous" onClick={() => setSelectedIndex((index) => (index - 1 + items.length) % items.length)} type="button" aria-label="Previous gallery item">‹</button>
              <button className="lightbox-nav lightbox-next" onClick={() => setSelectedIndex((index) => (index + 1) % items.length)} type="button" aria-label="Next gallery item">›</button>
              {selected.type === 'video'
                ? <video className="lightbox-video" src={selected.src} controls autoPlay playsInline preload="metadata" aria-label={selected.alt} />
                : <img src={selected.src} alt={selected.alt} />}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function JoinSection() {
  const [age, setAge] = useState('')
  const [error, setError] = useState('')
  const under18 = age !== '' && Number(age) < 18

  function handleSubmit(event) {
    event.preventDefault()
    const whatsapp = siteConfig.whatsapp.replace(/\D/g, '')
    const form = new FormData(event.currentTarget)
    const phone = form.get('phone')
    const phoneDigits = phone.replace(/\D/g, '')
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setError('Enter a valid phone number with 7 to 15 digits.')
      return
    }
    if (whatsapp.length < 7) {
      setError('The club WhatsApp number is not set yet. Add it in src/data.js before accepting applications.')
      return
    }
    const message = [
      'Hello ATK FC, I am interested in joining / attending trials.',
      '',
      `Name: ${form.get('name')}`,
      `Age: ${form.get('age')}`,
      `Position: ${form.get('position')}`,
      `${under18 ? 'Parent / guardian phone' : 'Phone'}: ${phone}`,
    ]
    if (under18) {
      message.push(`Parent / guardian name: ${form.get('parentName')}`)
    }
    window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(message.join('\n'))}`, '_blank', 'noopener,noreferrer')
    setError('')
  }

  return (
    <section className="section join-section" id="join">
      <div className="page-wrap join-layout">
        <Reveal className="join-copy">
          <h2>WEAR THE<br /><i>BADGE</i></h2>
          <p>Register for trials. We will contact you with the date and venue.</p>
        </Reveal>
        <Reveal className="join-form-wrap" delay={0.12}>
          <form className="join-form" onSubmit={handleSubmit}>
            <div className="form-head"><span>TRIALS / PLAYER REGISTRATION</span><span>01 — 05</span></div>
            <label className="form-field"><span>FULL NAME <b>*</b></span><input name="name" placeholder="Your full name" autoComplete="name" required /></label>
            <div className="form-row">
              <label className="form-field"><span>AGE <b>*</b></span><input type="number" name="age" min="5" max="99" placeholder="Your age" value={age} onChange={(event) => setAge(event.target.value)} required /></label>
              <label className="form-field"><span>POSITION <b>*</b></span><select name="position" defaultValue="" required><option value="" disabled>Select position</option>{positions.slice(1).map((position) => <option key={position}>{position}</option>)}<option>Other / Not sure</option></select></label>
            </div>
            <label className="form-field"><span>{under18 ? 'PARENT / GUARDIAN PHONE' : 'PHONE NUMBER'} <b>*</b></span><input name="phone" type="tel" inputMode="tel" minLength={7} maxLength={20} placeholder={under18 ? "Parent or guardian's phone" : 'Your phone number'} autoComplete="tel" required /></label>
            <AnimatePresence initial={false}>
              {under18 && (
                <motion.fieldset className="guardian-fields" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.24 }}>
                  <legend>PARENT / GUARDIAN DETAILS <b>*</b></legend>
                  <label className="form-field"><span>PARENT / GUARDIAN NAME <b>*</b></span><input name="parentName" autoComplete="name" placeholder="Parent or guardian's name" required={under18} /></label>
                </motion.fieldset>
              )}
            </AnimatePresence>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-gold form-submit" type="submit">SEND YOUR INTEREST <Arrow diagonal /></button>
            <p className="form-note">{siteConfig.whatsapp ? 'Your message opens in WhatsApp. This website does not store your details.' : 'WhatsApp submissions are unavailable until the club number is configured.'}</p>
          </form>
        </Reveal>
      </div>
    </section>
  )
}

function Sponsors() {
  if (!sponsors.length) return null
  return (
    <section className="sponsors-section">
      <div className="page-wrap sponsors-inner">
        <span className="sponsors-heading">OUR SPONSORS</span>
        <div className="sponsor-logos">
          {sponsors.map((sponsor) => (
            <span key={sponsor.name}>{sponsor.name}</span>
          ))}
        </div>
      </div>
    </section>
  )
}

function Contact() {
  if (!hasContact) return null
  const hasPhone = Boolean(siteConfig.phone)
  const hasEmail = Boolean(siteConfig.email)
  const hasInstagram = Boolean(siteConfig.instagram)
  const hasWhatsapp = siteConfig.whatsapp.replace(/\D/g, '').length >= 7
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${siteConfig.groundName}, ${siteConfig.groundAddress}`)}`
  const instagramHref = /^https?:\/\//i.test(siteConfig.instagram)
    ? siteConfig.instagram
    : `https://instagram.com/${siteConfig.instagram.replace(/^@/, '')}`

  return (
    <section className="footer-contact" id="contact">
      <div className="page-wrap footer-contact-grid">
        <div className="footer-club">
          <CrestCrop />
          <strong>ATK FC</strong>
        </div>
        <div className="footer-details">
          <strong>Contact</strong>
          {siteConfig.groundName && <span>{siteConfig.groundName}</span>}
          {siteConfig.groundAddress && <span>{siteConfig.groundAddress}</span>}
          {hasPhone && <a href={`tel:${siteConfig.phone.replace(/\D/g, '')}`}>{siteConfig.phone}</a>}
          {hasEmail && <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>}
          {siteConfig.groundAddress && <a className="directions-link" href={directionsHref} target="_blank" rel="noreferrer">GET DIRECTIONS <Arrow diagonal /></a>}
          {hasWhatsapp && (
            <a className="whatsapp-button" href={`https://wa.me/${siteConfig.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">
              <span aria-hidden="true">◉</span> WhatsApp us
            </a>
          )}
          {hasInstagram && <div className="footer-socials"><a href={instagramHref} target="_blank" rel="noreferrer">Instagram</a></div>}
        </div>
        {siteConfig.groundAddress && (
          <a className="ground-location-card" href={directionsHref} target="_blank" rel="noreferrer">
            <span>HOME GROUND</span>
            <strong>{siteConfig.groundName || 'ATK FC'}</strong>
            <p>{siteConfig.groundAddress}</p>
            <span className="ground-directions">GET DIRECTIONS <Arrow diagonal /></span>
          </a>
        )}
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="page-wrap footer-bottom">© {new Date().getFullYear()} ATK FC. All rights reserved.</div>
    </footer>
  )
}

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <TournamentSection />
        <MatchStrip />
        <ResultsTicker />
        <MatchCentre />
        <Squad />
        <ClubStory />
        <NewsSection />
        <GallerySection />
        <JoinSection />
        <Sponsors />
        <Contact />
      </main>
      <Footer />
    </>
  )
}
