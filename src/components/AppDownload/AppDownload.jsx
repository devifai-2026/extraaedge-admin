import { useState, useMemo } from 'react'
import AndroidIcon from '@mui/icons-material/Android'
import CloseIcon from '@mui/icons-material/Close'
import GetAppIcon from '@mui/icons-material/GetApp'
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard'
import { ANDROID_APP } from '../../lib/config'
import { downloadAndroidApp, shouldShowAppPopup, markAppPopupDone, makeSnowflakes } from './download'
import ScratchCard from './ScratchCard'
import snowEdge from './snow-edge.svg'
import snowGround from './snow-ground.svg'
import garlandImg from './garland.svg'
import heroGifts from './hero-gifts.svg'
import './AppDownload.css'

// A clean Santa cap: a red cone flopping to the right, a soft white fur brim
// and a round pom-pom. Drawn upright; callers tilt it with CSS.
function SantaCap({ className }) {
  return (
    <svg className={className} viewBox="0 0 96 72" width="64" height="48" aria-hidden="true">
      <defs>
        <linearGradient id="cap-red" x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#ff4d4d" />
          <stop offset="1" stopColor="#c81e32" />
        </linearGradient>
        <radialGradient id="pom" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e9edf2" />
        </radialGradient>
      </defs>
      {/* cone: rises from the brim on the left and flops over to the pom at top-right */}
      <path d="M14 50 C16 22 44 6 72 14 C84 17 86 30 78 34 C66 28 40 30 30 50 Z"
        fill="url(#cap-red)" />
      {/* soft sheen */}
      <path d="M22 44 C28 24 48 14 64 18 C52 20 34 30 30 46 Z" fill="#ffffff" opacity="0.14" />
      {/* fluffy fur brim as overlapping circles */}
      <g fill="#ffffff">
        <circle cx="16" cy="52" r="9" />
        <circle cx="30" cy="54" r="10" />
        <circle cx="46" cy="54" r="10" />
        <circle cx="62" cy="52" r="9" />
      </g>
      {/* pom-pom */}
      <circle cx="80" cy="30" r="10" fill="url(#pom)" />
    </svg>
  )
}

// A layer of falling snowflakes (CSS-animated). Positions are randomised once
// per mount in useMemo — random values must not be computed during render.
function Snow({ count = 18 }) {
  const flakes = useMemo(() => makeSnowflakes(count), [count])
  return (
    <div className="snow-layer" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.i}
          className="snowflake"
          style={{
            left: `${f.left}%`,
            fontSize: `${f.size}px`,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
            '--drift': `${f.drift}px`,
          }}
        >
          {f.glyph}
        </span>
      ))}
    </div>
  )
}

// Staff Android app ("CloseFlow") distribution surfaces for the web admin:
//   - DownloadAppButton : a header/navbar icon-button that starts the download.
//   - AppDownloadBanner : a dismissible strip on the dashboard.
//   - AppDownloadPopup  : a modal shown once per login.
// Download + one-time-popup logic lives in ./download.js.

/** Compact header button — always visible in the top bar. */
export function DownloadAppButton() {
  return (
    <button
      className="app-dl-btn"
      title="Download Android app"
      onClick={() => downloadAndroidApp('header')}
    >
      <AndroidIcon fontSize="small" />
      <span className="app-dl-btn-label">Download Android app</span>
    </button>
  )
}

/** Dismissible dashboard banner, styled as a Christmas gift the user scratches
 *  open to reveal the Android app offer. Dismissal is remembered per browser. */
export function AppDownloadBanner() {
  const [hidden, setHidden] = useState(() => localStorage.getItem('ee_app_banner_dismissed') === '1')
  const [revealed, setRevealed] = useState(false)
  if (hidden) return null
  return (
    <div className="app-xmas-banner">
      {/* falling snow + a soft glow live in CSS */}
      <div className="xmas-snow" aria-hidden="true">{'❄ ❅ ❄ ❆ ❄ ❅ ❆ ❄'.split(' ').map((s, i) => <span key={i}>{s}</span>)}</div>

      <div className="xmas-left">
        <div className="xmas-gift">🎁</div>
        <div className="xmas-copy">
          <strong>🎄 A little gift for you</strong>
          <span>Scratch the card to unwrap it →</span>
        </div>
      </div>

      <ScratchCard
        width={300}
        height={92}
        foilLabel="Scratch to reveal 🎁"
        onRevealed={() => setRevealed(true)}
      >
        <div className={`xmas-prize ${revealed ? 'pop' : ''}`}>
          <AndroidIcon className="xmas-prize-icon" />
          <div className="xmas-prize-text">
            <strong>CloseFlow is on Android!</strong>
            <span>Your leads &amp; follow-ups, in your pocket.</span>
          </div>
          <button className="xmas-prize-btn" onClick={() => downloadAndroidApp('banner')}>
            <GetAppIcon fontSize="small" /> Download
          </button>
        </div>
      </ScratchCard>

      <button
        className="xmas-close"
        title="Dismiss"
        onClick={() => { localStorage.setItem('ee_app_banner_dismissed', '1'); setHidden(true) }}
      >
        <CloseIcon fontSize="small" />
      </button>
    </div>
  )
}

// Shown once per login and UNBYPASSABLE: no close button, no "maybe later", and
// clicking the backdrop does nothing. The only way out is to scratch the gift
// open and tap the download (which closes it). A pure mystery before scratching
// — no product, no brand, no Android. The gate (shouldShowAppPopup) runs in lazy
// initial state, so there's no setState-in-effect and it fires once per login.
export function AppDownloadPopup() {
  const [open, setOpen] = useState(() => shouldShowAppPopup())
  const [revealed, setRevealed] = useState(false)
  if (!open) return null
  const close = () => setOpen(false)
  return (
    <div className="app-popup-overlay gift-overlay">
     <div className="gift-stage">
      <div className={`gift-popup ${revealed ? 'is-revealed' : ''}`}>
        {/* snow sits on the top edge / drifts down the red card */}
        <Snow count={26} />
        {/* festive frame (all generated SVGs): snow on top & bottom edges,
            and a garland draping from the corners */}
        <img className="gift-snow-edge" src={snowEdge} alt="" aria-hidden="true" />
        <img className="gift-snow-ground" src={snowGround} alt="" aria-hidden="true" />
        <img className="gift-garland-img" src={garlandImg} alt="" aria-hidden="true" />

        {/* ---- pre-scratch: pure mystery ---- */}
        {!revealed && (
          <div className="gift-tease">
            <img className="gift-hero" src={heroGifts} alt="" aria-hidden="true" />
            <h2>You&apos;ve got a gift!</h2>
            <p>Something special is waiting for you this season.</p>
          </div>
        )}

        {/* ---- the reveal: premium, brand-neutral gift (no Android icon/word) ---- */}
        {revealed && (
          <div className="gift-reveal">
            <div className="gift-badge">
              <SantaCap className="gift-cap" />
              <CardGiftcardIcon style={{ fontSize: 46 }} />
            </div>
            <span className="gift-eyebrow">🎄 Merry Christmas</span>
            <h2>A gift for you this Christmas</h2>
            <p>
              Your work, now in your pocket — leads, follow-ups, calls and admissions
              anywhere, with instant alerts. Sign in with your mobile number and you&apos;re set.
            </p>
            <button
              className="gift-cta"
              onClick={() => {
                // Persist BEFORE the download: downloadAndroidApp() triggers an
                // <a download> click that can begin a navigation and pre-empt the
                // synchronous localStorage write, which left the popup re-showing
                // on the next page load (users tapped it 5–8 times/day).
                markAppPopupDone()
                close()
                downloadAndroidApp('popup')
              }}
            >
              <GetAppIcon fontSize="small" /> Get the app
            </button>
            <span className="gift-meta">Free • ~{ANDROID_APP.sizeMb} MB</span>
          </div>
        )}

        {/* the scratch surface overlays the tease; clearing it flips to reveal */}
        {!revealed && (
          <div className="gift-scratch-slot">
            <ScratchCard
              width={380}
              height={120}
              foilLabel="Scratch to open 🎁"
              onRevealed={() => setRevealed(true)}
            >
              {/* a small teaser peeks through as the foil is scratched away */}
              <div className="gift-scratch-under">
                <span className="gift-scratch-emoji">🎄</span>
                <span className="gift-scratch-text">Keep scratching…</span>
              </div>
            </ScratchCard>
          </div>
        )}
      </div>
     </div>
    </div>
  )
}
