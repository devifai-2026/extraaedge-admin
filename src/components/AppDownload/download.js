import { ANDROID_APP, API_URL } from '../../lib/config'
import { auth } from '../../lib/api'

// Record the tap for product-owner adoption metrics. Fire-and-forget, no auth
// header needed (public endpoint); we send who/where for grouping only. Uses
// keepalive so it survives the navigation the download triggers.
function trackDownload(surface) {
  try {
    const user = auth.getUser?.() || {}
    const tenant = auth.getTenant?.() || {}
    fetch(`${API_URL}/app-downloads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        app: 'staff',
        surface,
        tenant_slug: tenant.slug || undefined,
        user_id: user.id || undefined,
        user_name: user.name || undefined,
        platform: 'web',
      }),
    }).catch(() => {})
  } catch { /* never block the download */ }
}

/** Trigger the APK download. On a phone this saves the file; on desktop it
 *  downloads too (so the user can transfer / scan it). `surface` is the UI
 *  that triggered it (banner | popup | header), for metrics. */
export function downloadAndroidApp(surface = 'other') {
  trackDownload(surface)
  const a = document.createElement('a')
  a.href = ANDROID_APP.url
  a.setAttribute('download', 'CloseFlow.apk')
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

// One-time-per-login gate. `auth.setSession` bumps `ee_login_nonce` on every
// successful login; the popup shows once per login — but it is UNBYPASSABLE, so
// it must survive a page reload. We therefore only mark it done once the user
// actually acts on it (taps download), via markAppPopupDone(). shouldShowAppPopup
// is a pure check with no side effect: reloading before downloading re-shows it.
const LOGIN_NONCE_KEY = 'ee_login_nonce'
const POPUP_SEEN_KEY = 'ee_app_popup_seen_nonce'
const GOT_APP_KEY = 'ee_app_downloaded' // permanent: user has the app on this device

export function shouldShowAppPopup() {
  // Once the user has downloaded from this browser, never nag again — on any
  // later login. (They already have the app.)
  if (localStorage.getItem(GOT_APP_KEY) === '1') return false
  const nonce = localStorage.getItem(LOGIN_NONCE_KEY)
  if (!nonce) return false
  return localStorage.getItem(POPUP_SEEN_KEY) !== nonce
}

// Mark the popup satisfied: once for this login (nonce) AND permanently (the
// user has now downloaded the app). Called only when the user taps download —
// and before the download navigation, so the writes are not pre-empted.
export function markAppPopupDone() {
  const nonce = localStorage.getItem(LOGIN_NONCE_KEY)
  if (nonce) localStorage.setItem(POPUP_SEEN_KEY, nonce)
  localStorage.setItem(GOT_APP_KEY, '1')
}

// Snowflake field for the festive popup. Generated outside React (random values
// must not run during render); callers memoise the result per mount.
export function makeSnowflakes(count = 18) {
  return Array.from({ length: count }, (_, i) => ({
    i,
    left: Math.round((i / count) * 100 + (Math.random() * 6 - 3)),
    dur: 4 + Math.random() * 5,
    delay: -(Math.random() * 9),
    size: 7 + Math.random() * 9,
    drift: Math.round(Math.random() * 24 - 12),
    glyph: i % 3 === 0 ? '❆' : i % 3 === 1 ? '❅' : '❄',
  }))
}
