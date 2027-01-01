// Backend host resolution, in priority order:
//   1. VITE_SERVER_HOST env var (set this on Render to point at any backend)
//   2. import.meta.env.PROD  → the deployed backend (production build)
//   3. local dev server
//
// This means a `vite build` (Render's build step sets PROD=true) automatically
// targets the deployed backend instead of localhost — so a reload / direct
// API call from the Render-hosted frontend never tries to reach localhost:4000.
// `api.js` and `socket.js` additionally honor VITE_API_BASE_URL, which wins
// over everything here when set.
const PROD_HOST = 'https://admissioncrm.live';
const LOCAL_HOST = 'http://localhost:4000';

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

// True on a production build (vite build); local `npm run dev` keeps it false.
export const isProd = env.PROD === true;

export const SERVER_HOST = env.VITE_SERVER_HOST || (isProd ? PROD_HOST : LOCAL_HOST);
export const API_URL = `${SERVER_HOST}/api/v1`;

// The tenant logo is served by the backend's branding proxy and stored as a
// ROOT-RELATIVE path (e.g. "/api/v1/public/branding/demo/logo?v=..") so it's
// environment-independent. Resolve it against the backend host this build talks
// to; absolute URLs (legacy rows) and data: URIs pass through untouched.
export const resolveAssetUrl = (url) => {
  if (!url) return url;
  if (/^(https?:)?\/\//i.test(url) || url.startsWith('data:')) return url;
  return `${SERVER_HOST}${url.startsWith('/') ? '' : '/'}${url}`;
};

// ---------------------------------------------------------------------------
// Android Staff app ("CloseFlow") distribution.
// Public GCS object; served with Content-Disposition: attachment, so opening
// it on a phone downloads the APK straight to the device. Override with
// VITE_ANDROID_APK_URL if the hosting location changes.
// Keep the version in the file name: each release gets its own link, so phones
// never get a cached older build.
const ANDROID_VERSION = env.VITE_ANDROID_APP_VERSION || '1.1.0';
export const ANDROID_APP = {
  url: env.VITE_ANDROID_APK_URL ||
    `https://storage.googleapis.com/extraaedge-app-dist/staff/closeflow-staff-${ANDROID_VERSION}.apk`,
  version: ANDROID_VERSION,
  sizeMb: 83,
};

// Call recorder app: a separate Android app that uploads call recordings. The
// staff app above does not record calls. Served from public/downloads; keep the
// version in the file name so phones never get a cached older build.
const RECORDER_VERSION = '1.3';
export const RECORDER_APP = {
  url: env.VITE_RECORDER_APK_URL || `/downloads/call-recorder-${RECORDER_VERSION}.apk`,
  version: RECORDER_VERSION,
};
