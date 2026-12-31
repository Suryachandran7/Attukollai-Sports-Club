import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useReducedMotion,
} from 'framer-motion'
import { clubStats, gallery, matches, news, players, siteConfig } from './data.js'

const Crest3D = lazy(() => import('./Crest3D.jsx'))
const positions = ['All', 'Goalkeeper', 'Defender', 'Midfielder', 'Forward']
const navItems = [
  ['Matches', '#matches'],
  ['Squad', '#squad'],
  ['News', '#news'],
  ['Gallery', '#gallery'],
  ['Join', '#join'],
  ['Contact', '#contact'],
]
const placeholderPlayers = Array.from({ length: 5 }, (_, index) => ({
  name: '[PLAYER NAME]',
  number: '[##]',
  position: index === 0 ? 'Goalkeeper' : 'Outfield',
  stats: null,
}))
const placeholderStories = [
  { category: 'CLUB NEWS', title: '[ADD A VERIFIED CLUB STORY]', date: '[DATE]', size: 'large' },
  { category: 'MATCHDAY', title: '[ADD A CONFIRMED MATCH UPDATE]', date: '[DATE]', size: 'small' },
  { category: 'FROM THE CLUB', title: '[ADD A VERIFIED COMMUNITY STORY]', date: '[DATE]', size: 'small' },
]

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

function Countdown() {
  const [remaining, setRemaining] = useState(null)

  useEffect(() => {
    const nextFixture = matches.fixtures.find((match) => match.dateTime && new Date(match.dateTime) > new Date())
    if (!nextFixture) return undefined
    const update = () => setRemaining(Math.max(0, new Date(nextFixture.dateTime).getTime() - Date.now()))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [])

  const values = remaining === null
    ? ['--', '--', '--']
    : [
        Math.floor(remaining / 86400000),
        Math.floor((remaining % 86400000) / 3600000),
        Math.floor((remaining % 3600000) / 60000),
      ].map((item) => String(item).padStart(2, '0'))

  return (
    <div className="countdown" aria-label={remaining === null ? 'Countdown available when the next match is confirmed' : 'Countdown to the next match'}>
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
          <p>The home of ATK FC. Fixtures, squad, news and trials in one place.</p>
          <div className="hero-actions">
            <a className="button button-gold" href="#join">Join the club <Arrow diagonal /></a>
            <a className="button button-glass" href="#matches">View fixtures <Arrow /></a>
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

function MatchStrip() {
  const nextFixture = matches.fixtures[0]
  return (
    <div className="match-strip page-wrap">
      <div className="match-strip-card">
        <div className="match-summary">
          <span className="match-kicker">NEXT MATCH</span>
          <strong>ATK FC <i>VS</i> {nextFixture?.opponent || '[OPPONENT]'}</strong>
          <span>{nextFixture?.date || '[DATE]'} · {nextFixture?.kickoff || '[KICK-OFF TIME]'} · {nextFixture?.venue || '[GROUND]'}</span>
        </div>
        <div className="strip-countdown"><Countdown /></div>
      </div>
    </div>
  )
}

function ResultsTicker() {
  const text = matches.results.length
    ? matches.results.map((match) => `ATK FC [${match.score || '– : –'}] ${match.opponent || '[OPPONENT]'}`).join(' ◆ ')
    : 'LATEST RESULTS ◆ ATK FC [–] : [–] [TEAM A] ◆ ATK FC [–] : [–] [TEAM B] ◆ ATK FC [–] : [–] [TEAM C] ◆'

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
  const [activeTab, setActiveTab] = useState('fixtures')
  const tabs = [
    ['fixtures', 'Fixtures'],
    ['results', 'Results'],
    ['table', 'Points Table'],
  ]
  const tabContent = {
    fixtures: matches.fixtures,
    results: matches.results,
    table: matches.table,
  }[activeTab]
  const placeholderMatches = [
    { opponent: '[TEAM A]', date: '[DATE]', kickoff: '[TIME]', venue: '[GROUND]', competition: '[COMPETITION]', home: true },
    { opponent: '[TEAM B]', date: '[DATE]', kickoff: '[TIME]', venue: '[GROUND]', competition: '[COMPETITION]', home: false },
    { opponent: '[TEAM C]', date: '[DATE]', kickoff: '[TIME]', venue: '[GROUND]', competition: '[COMPETITION]', home: true },
  ]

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
              {matches.table.length ? matches.table.map((row) => (
                <div className="table-row" key={row.position}><span>{row.position}</span><strong>{row.team}</strong><span>{row.played}</span><span>{row.won}</span><span>{row.drawn}</span><span>{row.lost}</span><b>{row.points}</b></div>
              )) : (
                <div className="table-empty"><span>—</span><strong>STANDINGS NOT PUBLISHED</strong><small>[POINTS TABLE DETAILS TO BE ADDED]</small></div>
              )}
            </div>
          ) : (
            <div className="fixture-grid">
              {(tabContent.length ? tabContent : placeholderMatches).map((match, index) => (
                <Reveal className="fixture-card" key={`${match.date}-${match.opponent}-${index}`} delay={index * 0.05}>
                  <div className="fixture-topline"><span>{match.date || '[DATE]'} · {match.kickoff || '[TIME]'}</span><strong>{match.home === false ? 'AWAY' : 'HOME'}</strong></div>
                  <div className="fixture-teams">
                    {match.home === false ? <><span className="fixture-opponent">[{match.opponent || 'TEAM'}]</span><span>ATK FC</span></> : <><span>ATK FC</span><span className="fixture-opponent">[{match.opponent || 'TEAM'}]</span></>}
                    {activeTab === 'results' && <b>{match.score || '[– : –]'}</b>}
                  </div>
                  <div className="fixture-meta">{match.competition || '[COMPETITION]'} <span>·</span> {match.venue || '[GROUND]'}</div>
                </Reveal>
              ))}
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
  const data = players.length ? players : placeholderPlayers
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
                      {player.photo ? <img src={player.photo} alt="" loading="lazy" /> : <span>PLAYER PHOTO</span>}
                    </span>
                    <span className="player-info">
                      <strong className="player-number">{player.number || '00'}</strong>
                      <span>
                        <b>{player.name || '[PLAYER NAME]'}</b>
                        {player.position && !player.position.startsWith('[') && <small>{player.position}</small>}
                      </span>
                    </span>
                    <span className="player-stat-panel">
                      <span>PLAYER PROFILE</span>
                      <strong>{player.stats || '[PLAYER STATS TO BE ADDED]'}</strong>
                    </span>
                  </motion.button>
                )
              })}
            </div>
          </div>
        ))}
        <Reveal className="squad-footnote">
          <span>5-A-SIDE · FIVE PLAYERS ON PITCH · PLAYER DETAILS ARE PLACEHOLDERS</span>
          <a href="#join">INTERESTED IN JOINING? <Arrow diagonal /></a>
        </Reveal>
      </div>
    </section>
  )
}

function CountUp({ value, placeholder }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  const [display, setDisplay] = useState(value === null ? placeholder : '0')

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
  const stats = [
    { label: 'Founded', value: clubStats.founded, placeholder: '[YEAR]' },
    { label: 'PLAYERS', value: clubStats.players, placeholder: '[##]' },
    { label: 'Trophies', value: clubStats.trophies, placeholder: '[00]' },
  ]

  return (
    <section className="story-section" id="story">
      <div className="page-wrap story-inner">
        <Reveal className="story-copy">
          <h2>ONE BADGE.<br />ONE FAMILY.</h2>
          <p>[YOUR CLUB STORY: WHO STARTED ATK FC, WHERE YOU PLAY, AND WHAT THE BADGE MEANS TO YOUR PLAYERS.]</p>
        </Reveal>
        <Reveal className="story-stats" delay={0.12}>
          {stats.map((item) => (
            <div className="story-stat" key={item.label}>
              <CountUp value={item.value} placeholder={item.placeholder} />
              <span>{item.label}</span>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  )
}

function NewsSection() {
  const articles = news.length ? news : placeholderStories

  return (
    <section className="section news-section" id="news">
      <div className="page-wrap">
        <SectionTitle title="CLUB NEWS" />
        <div className="news-layout">
          {articles.slice(0, 3).map((article, index) => (
            <Reveal className={`news-card news-card-${index + 1}`} key={`${article.title}-${index}`} delay={index * .06}>
              {index === 0 && (
                <div className="news-photo">
                  {article.image
                    ? <img src={article.image} alt="" loading="lazy" />
                    : <span>MATCH PHOTO</span>}
                </div>
              )}
              <div className="news-copy">
                <span className="news-category">{article.category || '[CATEGORY]'}</span>
                <h3>{article.title}</h3>
                {index === 0 && <p>{article.excerpt || '[ADD A VERIFIED MATCH REPORT.]'}</p>}
                {index === 1
                  ? <a href="#join">Register now <Arrow diagonal /></a>
                  : <span className="news-date">{article.date || '[DATE]'}</span>}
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
              <img src={item.type === 'video' ? item.poster : item.src} alt="" loading="lazy" />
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
    const phoneNumbers = [form.get('phone'), form.get('parentPhone')].filter(Boolean)
    const hasInvalidPhone = phoneNumbers.some((value) => {
      const digits = value.replace(/\D/g, '')
      return digits.length < 7 || digits.length > 15
    })
    if (hasInvalidPhone) {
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
      `Phone: ${form.get('phone')}`,
    ]
    if (under18) {
      message.push(`Parent / guardian name: ${form.get('parentName')}`)
      message.push(`Parent / guardian phone: ${form.get('parentPhone')}`)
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
            <div className="form-head"><span>TRIALS / PLAYER REGISTRATION</span><span>01 — 06</span></div>
            <label className="form-field"><span>FULL NAME <b>*</b></span><input name="name" placeholder="Your full name" autoComplete="name" required /></label>
            <div className="form-row">
              <label className="form-field"><span>AGE <b>*</b></span><input type="number" name="age" min="5" max="99" placeholder="Your age" value={age} onChange={(event) => setAge(event.target.value)} required /></label>
              <label className="form-field"><span>POSITION <b>*</b></span><select name="position" defaultValue="" required><option value="" disabled>Select position</option>{positions.slice(1).map((position) => <option key={position}>{position}</option>)}<option>Other / Not sure</option></select></label>
            </div>
            <label className="form-field"><span>PHONE NUMBER <b>*</b></span><input name="phone" type="tel" inputMode="tel" minLength={7} maxLength={20} placeholder="Your phone number" autoComplete="tel" required /></label>
            <AnimatePresence initial={false}>
              {under18 && (
                <motion.fieldset className="guardian-fields" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.24 }}>
                  <legend>PARENT / GUARDIAN DETAILS <b>*</b></legend>
                  <label className="form-field"><span>PARENT / GUARDIAN NAME <b>*</b></span><input name="parentName" autoComplete="name" placeholder="Parent or guardian's name" required={under18} /></label>
                  <label className="form-field"><span>PARENT / GUARDIAN PHONE <b>*</b></span><input name="parentPhone" type="tel" inputMode="tel" minLength={7} maxLength={20} placeholder="Parent or guardian's phone" required={under18} /></label>
                </motion.fieldset>
              )}
            </AnimatePresence>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-gold form-submit" type="submit">SEND YOUR INTEREST <Arrow diagonal /></button>
            <p className="form-note">Your message opens in WhatsApp. This website does not store your details.</p>
          </form>
        </Reveal>
      </div>
    </section>
  )
}

function Sponsors() {
  return (
    <section className="sponsors-section">
      <div className="page-wrap sponsors-inner">
        <span className="sponsors-heading">OUR SPONSORS</span>
        <div className="sponsor-logos">
          {['[SPONSOR LOGO]', '[SPONSOR LOGO]', '[SPONSOR LOGO]', '[SPONSOR LOGO]'].map((sponsor, index) => (
            <span key={index}>{sponsor}</span>
          ))}
        </div>
      </div>
    </section>
  )
}

function Contact() {
  const hasPhone = !siteConfig.phone.startsWith('[')
  const hasEmail = !siteConfig.email.startsWith('[')
  const hasInstagram = !siteConfig.instagram.startsWith('[')
  const hasWhatsapp = siteConfig.whatsapp.replace(/\D/g, '').length >= 7
  const whatsappHref = hasWhatsapp ? `https://wa.me/${siteConfig.whatsapp.replace(/\D/g, '')}` : '#join'
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${siteConfig.groundName}, ${siteConfig.groundAddress}`)}`

  return (
    <section className="footer-contact" id="contact">
      <div className="page-wrap footer-contact-grid">
        <div className="footer-club">
          <CrestCrop />
          <strong>ATK FC</strong>
        </div>
        <div className="footer-details">
          <strong>Contact</strong>
          <span>{siteConfig.groundName}</span>
          <span>{siteConfig.groundAddress}</span>
          <a href={hasPhone ? `tel:${siteConfig.phone.replace(/\D/g, '')}` : '#join'}>{siteConfig.phone}</a>
          <span className="review-rating"><strong>{siteConfig.googleRating}</strong><span>★ · Google reviews</span></span>
          <a href={hasEmail ? `mailto:${siteConfig.email}` : '#join'}>{siteConfig.email}</a>
          <a className="directions-link" href={directionsHref} target="_blank" rel="noreferrer">GET DIRECTIONS <Arrow diagonal /></a>
          <a className="whatsapp-button" href={whatsappHref} target={hasWhatsapp ? '_blank' : undefined} rel="noreferrer">
            <span aria-hidden="true">◉</span> WhatsApp us
          </a>
          <div className="footer-socials">
            <a href={hasInstagram ? `https://instagram.com/${siteConfig.instagram.replace(/^@/, '')}` : '#contact'} target={hasInstagram ? '_blank' : undefined} rel="noreferrer">Instagram</a>
            <a href="#contact">YouTube</a>
          </div>
        </div>
        <a className="map-placeholder" href={directionsHref} target="_blank" rel="noreferrer" aria-label={`Get directions to ${siteConfig.groundName}`}>
          <svg role="img" aria-label={`Map location for ${siteConfig.groundName}`} viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice">
            <g fill="none" stroke="var(--line)" strokeWidth="10">
              <path d="M-10 60 140 90 260 40 410 70" />
              <path d="m-10 190 130-40 180 30 110-40" />
              <path d="m100-10 40 100-20 60 50 100" />
              <path d="m290-10-30 50 40 140-20 70" />
            </g>
            <path d="M200 80c-17 0-30 13-30 30 0 22 30 48 30 48s30-26 30-48c0-17-13-30-30-30z" fill="var(--gold)" />
            <circle cx="200" cy="110" r="10" fill="var(--page-bg)" />
            <text x="200" y="190" textAnchor="middle" fill="var(--text)" fontSize="14" fontFamily="Inter, sans-serif">{siteConfig.groundName}</text>
          </svg>
          <span className="map-directions">DIRECTIONS <Arrow diagonal /></span>
        </a>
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
