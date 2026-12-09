// Server-Verified Time-Limited Access Key & Admin Auth Client Service

const DEVICE_ID_KEY = 'tkd_access_device_id_v1';
const ACCESS_SESSION_KEY = 'tkd_access_session_v1';
const ADMIN_AUTH_KEY = 'tkd_access_admin_auth_v1';

export function getOrCreateDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getFriendlyDeviceLabel() {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  let os = 'Desktop';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} on ${os}`;
}

export function loadStoredAccessSession() {
  try {
    const raw = localStorage.getItem(ACCESS_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.key ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredAccessSession(session) {
  try {
    if (!session) {
      localStorage.removeItem(ACCESS_SESSION_KEY);
      return;
    }
    localStorage.setItem(ACCESS_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearStoredAccessSession() {
  try {
    localStorage.removeItem(ACCESS_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function loadStoredAdminAuth() {
  try {
    const raw = localStorage.getItem(ADMIN_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.token) return null;
    if (parsed.expiresAt && Date.now() >= Number(parsed.expiresAt)) {
      localStorage.removeItem(ADMIN_AUTH_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredAdminAuth(authObj) {
  try {
    if (!authObj) {
      localStorage.removeItem(ADMIN_AUTH_KEY);
      return;
    }
    localStorage.setItem(ADMIN_AUTH_KEY, JSON.stringify(authObj));
  } catch {
    // ignore
  }
}

export function clearStoredAdminAuth() {
  try {
    localStorage.removeItem(ADMIN_AUTH_KEY);
  } catch {
    // ignore
  }
}

export function buildDirectKeyUrl(key) {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.set('key', String(key || '').trim().toUpperCase());
    return url.toString();
  } catch {
    return `?key=${encodeURIComponent(String(key || '').trim().toUpperCase())}`;
  }
}

export function formatRemainingDuration(ms) {
  if (ms === null || ms === undefined) return 'Lifetime';
  const clamped = Math.max(0, Number(ms) || 0);
  if (clamped <= 0) return 'Expired';

  const totalSec = Math.floor(clamped / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return `${days}d ${hours}h ${String(mins).padStart(2, '0')}m`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

async function callAccessApi(payload, token = null, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const resp = await fetch('/api/access', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: controller.signal
    });

    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: resp.status,
        networkError: true,
        error: `Unexpected server response (${resp.status}).`
      };
    }

    const data = await resp.json();
    return {
      ...data,
      status: resp.status
    };
  } catch (err) {
    return {
      ok: false,
      networkError: true,
      error: err?.name === 'AbortError'
        ? 'Verification request timed out. Please check your internet connection.'
        : 'Unable to reach verification server. Please check your connection.'
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function pingAccessServer() {
  try {
    const resp = await fetch('/api/access?action=ping', { method: 'GET', cache: 'no-store' });
    if (!resp.ok) return { ok: false, status: resp.status };
    return await resp.json();
  } catch {
    return { ok: false, networkError: true };
  }
}

export async function verifyAccessKey(key) {
  const deviceId = getOrCreateDeviceId();
  const deviceLabel = getFriendlyDeviceLabel();
  return callAccessApi({
    action: 'verify',
    key: String(key || '').trim().toUpperCase(),
    deviceId,
    deviceLabel
  });
}

export async function heartbeatAccessKey(key) {
  const deviceId = getOrCreateDeviceId();
  const deviceLabel = getFriendlyDeviceLabel();
  return callAccessApi({
    action: 'heartbeat',
    key: String(key || '').trim().toUpperCase(),
    deviceId,
    deviceLabel
  });
}

export async function adminLogin(adminId, password) {
  return callAccessApi({
    action: 'admin_login',
    adminId: String(adminId || '').trim(),
    password: String(password || '')
  });
}

export async function adminListKeys(token) {
  return callAccessApi({ action: 'admin_list' }, token);
}

export async function adminCreateKey(token, keyConfig) {
  return callAccessApi({ action: 'admin_create', ...keyConfig }, token);
}

export async function adminUpdateKey(token, key, operation, extra = {}) {
  return callAccessApi({
    action: 'admin_update',
    key,
    operation,
    ...extra
  }, token);
}

export async function adminDeleteKey(token, key) {
  return callAccessApi({
    action: 'admin_delete',
    key
  }, token);
}
