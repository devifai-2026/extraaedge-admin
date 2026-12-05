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
// successful login; the popup shows once per nonce (once per login), not once
// ever and not on every reload. Returns true at most once per login.
const LOGIN_NONCE_KEY = 'ee_login_nonce'
const POPUP_SEEN_KEY = 'ee_app_popup_seen_nonce'

export function shouldShowAppPopup() {
  const nonce = localStorage.getItem(LOGIN_NONCE_KEY)
  if (!nonce) return false
  if (localStorage.getItem(POPUP_SEEN_KEY) === nonce) return false
  localStorage.setItem(POPUP_SEEN_KEY, nonce)
  return true
}
