import { useState } from 'react'
import InstallMobileIcon from '@mui/icons-material/InstallMobile'
import AndroidIcon from '@mui/icons-material/Android'
import CloseIcon from '@mui/icons-material/Close'
import GetAppIcon from '@mui/icons-material/GetApp'
import { ANDROID_APP } from '../../lib/config'
import { downloadAndroidApp, shouldShowAppPopup } from './download'
import './AppDownload.css'

// Staff Android app ("CloseFlow") distribution surfaces for the web admin:
//   - DownloadAppButton : a header/navbar icon-button that starts the download.
//   - AppDownloadBanner : a dismissible strip on the dashboard.
//   - AppDownloadPopup  : a modal shown once per login.
// Download + one-time-popup logic lives in ./download.js.

/** Compact header button — always visible in the top bar. */
export function DownloadAppButton() {
  return (
    <button
      className="header-btn app-dl-btn"
      title="Download Android app"
      onClick={() => downloadAndroidApp('header')}
    >
      <InstallMobileIcon fontSize="small" />
      <span className="app-dl-btn-label">Get app</span>
    </button>
  )
}

/** Dismissible banner for the dashboard. Stays dismissed for the browser. */
export function AppDownloadBanner() {
  const [hidden, setHidden] = useState(() => localStorage.getItem('ee_app_banner_dismissed') === '1')
  if (hidden) return null
  return (
    <div className="app-banner">
      <div className="app-banner-main">
        <span className="app-banner-icon"><AndroidIcon /></span>
        <div className="app-banner-text">
          <strong>CloseFlow is now on Android</strong>
          <span>Manage leads, follow-ups and admissions on the go. Install it on your phone.</span>
        </div>
      </div>
      <div className="app-banner-actions">
        <button className="app-banner-cta" onClick={() => downloadAndroidApp('banner')}>
          <GetAppIcon fontSize="small" /> Download APK
        </button>
        <button
          className="app-banner-close"
          title="Dismiss"
          onClick={() => { localStorage.setItem('ee_app_banner_dismissed', '1'); setHidden(true) }}
        >
          <CloseIcon fontSize="small" />
        </button>
      </div>
    </div>
  )
}

// Shown once per login. The gate (shouldShowAppPopup) is evaluated during the
// lazy initial-state call, so there is no setState-in-effect and it still runs
// exactly once when the component mounts after a fresh login.
export function AppDownloadPopup() {
  const [open, setOpen] = useState(() => shouldShowAppPopup())
  if (!open) return null
  const close = () => setOpen(false)
  return (
    <div className="app-popup-overlay" onClick={close}>
      <div className="app-popup" onClick={(e) => e.stopPropagation()}>
        <button className="app-popup-x" onClick={close} title="Close"><CloseIcon /></button>
        <div className="app-popup-badge"><AndroidIcon style={{ fontSize: 40 }} /></div>
        <h2>Get CloseFlow on your phone</h2>
        <p>
          The Android app puts your leads, follow-ups, calls and admissions in your
          pocket — with instant notifications. Install it once and sign in with your
          mobile number.
        </p>
        <div className="app-popup-actions">
          <button className="app-popup-primary" onClick={() => { downloadAndroidApp('popup'); close() }}>
            <GetAppIcon fontSize="small" /> Download Android app
          </button>
          <button className="app-popup-secondary" onClick={close}>Maybe later</button>
        </div>
        <span className="app-popup-meta">Android • ~{ANDROID_APP.sizeMb} MB • APK</span>
      </div>
    </div>
  )
}
