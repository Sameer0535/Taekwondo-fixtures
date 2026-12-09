import { useState, useEffect, useCallback, useMemo } from 'react';
import kyorixLogo from '../assets/kyorix-logo.png';
import {
  loadStoredAdminAuth,
  saveStoredAdminAuth,
  clearStoredAdminAuth,
  adminLogin,
  adminListKeys,
  adminCreateKey,
  adminUpdateKey,
  adminDeleteKey,
  buildDirectKeyUrl,
  formatRemainingDuration
} from '../services/accessService';

const DURATION_PRESETS = [
  { id: '60', label: '1 Hour', minutes: 60 },
  { id: '120', label: '2 Hours', minutes: 120 },
  { id: '360', label: '6 Hours', minutes: 360 },
  { id: '1440', label: '1 Day (24h)', minutes: 1440 },
  { id: '2880', label: '2 Days', minutes: 2880 },
  { id: '4320', label: '3 Days', minutes: 4320 },
  { id: '10080', label: '7 Days', minutes: 10080 },
  { id: '43200', label: '30 Days', minutes: 43200 },
  { id: 'lifetime', label: 'Lifetime', minutes: null }
];

function toLocalDateTimeInputValue(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getStatusBadgeStyle(status) {
  switch (status) {
    case 'active':
      return { className: 'badge badge-green', label: 'ACTIVE' };
    case 'unused':
      return { className: 'badge badge-blue', label: 'UNUSED' };
    case 'paused':
      return { className: 'badge badge-amber', label: 'PAUSED' };
    case 'revoked':
      return { className: 'badge badge-red', label: 'REVOKED' };
    case 'expired':
    default:
      return { className: 'badge badge-gray', label: 'EXPIRED' };
  }
}

function getLiveRemainingMs(keyObj, serverTimeOffset) {
  if (!keyObj || keyObj.validityMode === 'lifetime') return null;
  if (keyObj.validityMode === 'on_first_use' && !keyObj.firstActivatedAt) {
    return Math.max(0, Number(keyObj.durationMinutes || 0) * 60 * 1000);
  }
  if (!keyObj.expiresAt) return null;
  const approxServerNow = Date.now() + serverTimeOffset;
  return Math.max(0, Number(keyObj.expiresAt) - approxServerNow);
}

function AdminAccessPanel({ onExitAdmin }) {
  const [adminAuth, setAdminAuth] = useState(() => loadStoredAdminAuth());

  // Login Form State
  const [adminIdInput, setAdminIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Issued Keys State
  const [keys, setKeys] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');
  const [kvConfigured, setKvConfigured] = useState(true);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [, setClockTick] = useState(0);

  // Pass Generator Form State
  const [labelInput, setLabelInput] = useState('');
  const [customKeyInput, setCustomKeyInput] = useState('');
  const [countdownMode, setCountdownMode] = useState('on_first_use'); // 'on_first_use' | 'fixed_expiry'
  const [selectedPreset, setSelectedPreset] = useState('1440'); // '60'..'43200' | 'lifetime' | 'custom'
  const [customMinutes, setCustomMinutes] = useState('1440');
  const [fixedExpiryInput, setFixedExpiryInput] = useState(() => toLocalDateTimeInputValue(Date.now() + 24 * 60 * 60 * 1000));
  const [maxDevices, setMaxDevices] = useState('1');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState('');
  const [justCreatedKey, setJustCreatedKey] = useState(null);

  // Row Actions & Filters
  const [busyRowOps, setBusyRowOps] = useState({}); // { [key]: 'pause' | 'resume' | 'restore' | 'extend' | 'reset_devices' | 'revoke' | 'delete' }
  const [copiedId, setCopiedId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Tick every second so countdown timers update live
  useEffect(() => {
    const timer = setInterval(() => {
      setClockTick(t => t + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const refreshKeys = useCallback(async (tokenToUse) => {
    const tok = tokenToUse || adminAuth?.token;
    if (!tok) return;
    setListLoading(true);
    setListError('');
    try {
      const res = await adminListKeys(tok);
      if (res.status === 401) {
        clearStoredAdminAuth();
        setAdminAuth(null);
        setLoginError('Session expired or invalid. Please sign in again.');
        return;
      }
      if (!res.ok) {
        setListError(res.error || 'Failed to load access keys.');
        return;
      }
      if (res.serverTime) {
        setServerOffsetMs(res.serverTime - Date.now());
      }
      setKvConfigured(res.kvConfigured !== false);
      setKeys(Array.isArray(res.keys) ? res.keys : []);
    } finally {
      setListLoading(false);
    }
  }, [adminAuth]);

  useEffect(() => {
    if (adminAuth?.token) {
      refreshKeys(adminAuth.token);
    }
  }, [adminAuth?.token, refreshKeys]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!adminIdInput.trim() || !passwordInput) {
      setLoginError('Please enter both Admin ID and Admin Password.');
      return;
    }
    setLoginLoading(true);
    setLoginError('');
    try {
      const res = await adminLogin(adminIdInput.trim(), passwordInput);
      if (!res.ok) {
        setLoginError(res.error || 'Authentication failed.');
        return;
      }
      const nextAuth = {
        token: res.token,
        adminId: res.adminId,
        expiresAt: res.expiresAt
      };
      saveStoredAdminAuth(nextAuth);
      setAdminAuth(nextAuth);
      setPasswordInput('');
      if (res.serverTime) {
        setServerOffsetMs(res.serverTime - Date.now());
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    clearStoredAdminAuth();
    setAdminAuth(null);
    setKeys([]);
    setJustCreatedKey(null);
  };

  const handlePresetClick = (preset) => {
    setSelectedPreset(preset.id);
    if (preset.id !== 'lifetime' && preset.minutes) {
      setCustomMinutes(String(preset.minutes));
      if (countdownMode === 'fixed_expiry') {
        setFixedExpiryInput(toLocalDateTimeInputValue(Date.now() + serverOffsetMs + preset.minutes * 60 * 1000));
      }
    }
  };

  const handleCreatePass = async (e) => {
    e.preventDefault();
    if (!adminAuth?.token) return;

    const isLifetime = selectedPreset === 'lifetime';
    const effectiveMode = isLifetime ? 'lifetime' : countdownMode;

    let payload = {
      label: labelInput.trim() || 'Tournament Organizer',
      customKey: customKeyInput.trim().toUpperCase(),
      validityMode: effectiveMode,
      maxDevices: Number(maxDevices)
    };

    if (effectiveMode === 'on_first_use') {
      const mins = Number(customMinutes);
      if (!Number.isFinite(mins) || mins < 1) {
        setCreateError('Please enter a valid duration in minutes (minimum 1 minute).');
        return;
      }
      payload.durationMinutes = Math.round(mins);
    } else if (effectiveMode === 'fixed_expiry') {
      const parsedMs = Date.parse(fixedExpiryInput);
      if (!Number.isFinite(parsedMs)) {
        setCreateError('Please choose a valid expiry date and time.');
        return;
      }
      payload.expiresAt = parsedMs;
    }

    setCreateLoading(true);
    setCreateError('');
    try {
      const res = await adminCreateKey(adminAuth.token, payload);
      if (res.status === 401) {
        clearStoredAdminAuth();
        setAdminAuth(null);
        setLoginError('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok) {
        setCreateError(res.error || 'Could not create access key.');
        return;
      }
      if (res.serverTime) {
        setServerOffsetMs(res.serverTime - Date.now());
      }
      if (res.key) {
        setKeys(prev => [res.key, ...prev.filter(k => k.key !== res.key.key)]);
        setJustCreatedKey(res.key);
        setLabelInput('');
        setCustomKeyInput('');
      }
    } finally {
      setCreateLoading(false);
    }
  };

  const handleRowOperation = async (keyCode, operation, extra = {}) => {
    if (!adminAuth?.token || busyRowOps[keyCode]) return;

    if (operation === 'delete' && !window.confirm(`Permanently delete access key ${keyCode}?`)) {
      return;
    }

    setBusyRowOps(prev => ({ ...prev, [keyCode]: operation }));
    try {
      if (operation === 'delete') {
        const res = await adminDeleteKey(adminAuth.token, keyCode);
        if (res.status === 401) {
          clearStoredAdminAuth();
          setAdminAuth(null);
          return;
        }
        if (!res.ok) {
          alert(res.error || 'Failed to delete key.');
          return;
        }
        setKeys(prev => prev.filter(k => k.key !== keyCode));
        if (justCreatedKey?.key === keyCode) {
          setJustCreatedKey(null);
        }
      } else {
        const res = await adminUpdateKey(adminAuth.token, keyCode, operation, extra);
        if (res.status === 401) {
          clearStoredAdminAuth();
          setAdminAuth(null);
          return;
        }
        if (!res.ok) {
          alert(res.error || `Failed to ${operation} key.`);
          return;
        }
        if (res.serverTime) {
          setServerOffsetMs(res.serverTime - Date.now());
        }
        if (res.key) {
          // Update immediately from single admin_update response without a second admin_list call
          setKeys(prev => prev.map(k => (k.key === res.key.key ? res.key : k)));
          if (justCreatedKey?.key === res.key.key) {
            setJustCreatedKey(res.key);
          }
        }
      }
    } finally {
      setBusyRowOps(prev => {
        const next = { ...prev };
        delete next[keyCode];
        return next;
      });
    }
  };

  const handleCopyText = async (text, tag) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(tag);
      setTimeout(() => setCopiedId(prev => (prev === tag ? '' : prev)), 2000);
    } catch {
      window.prompt('Copy:', text);
    }
  };

  const filteredKeys = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return keys.filter(k => {
      const rem = getLiveRemainingMs(k, serverOffsetMs);
      const effectiveStatus = (k.status === 'active' && k.validityMode !== 'lifetime' && rem !== null && rem <= 0)
        ? 'expired'
        : k.status;

      if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        (k.key || '').toLowerCase().includes(q) ||
        (k.label || '').toLowerCase().includes(q)
      );
    });
  }, [keys, searchQuery, statusFilter, serverOffsetMs]);

  // 1. Login Screen when not authenticated
  if (!adminAuth?.token) {
    return (
      <div style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem'
      }}>
        <div className="card" style={{ width: '100%', maxWidth: '420px', padding: '2rem', borderRadius: '14px', boxShadow: 'var(--shadow-lg)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: '1.5rem' }}>
            <img src={kyorixLogo} alt="Kyorix" style={{ height: '48px', width: 'auto', marginBottom: '0.75rem' }} />
            <h1 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Access Admin Portal</h1>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
              Sign in with your administrator credentials to issue and manage tournament passes.
            </p>
          </div>

          {loginError && (
            <div style={{
              padding: '0.7rem 0.9rem',
              borderRadius: '8px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '0.82rem',
              fontWeight: 600,
              marginBottom: '1rem'
            }}>
              {loginError}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="admin-id-input">Admin ID</label>
              <input
                id="admin-id-input"
                type="text"
                className="form-control"
                value={adminIdInput}
                onChange={e => setAdminIdInput(e.target.value)}
                placeholder="Enter Admin ID"
                autoComplete="username"
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="admin-pw-input">Admin Password</label>
              <input
                id="admin-pw-input"
                type="password"
                className="form-control"
                value={passwordInput}
                onChange={e => setPasswordInput(e.target.value)}
                placeholder="Enter Admin Password"
                autoComplete="current-password"
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loginLoading}
              style={{ width: '100%', padding: '0.7rem', marginTop: '0.25rem', fontWeight: 700 }}
            >
              {loginLoading ? 'Signing In...' : 'Sign In to Admin Portal'}
            </button>
          </form>

          <div style={{ marginTop: '1.25rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border-color)', textAlign: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onExitAdmin}
            >
              Back to Fixtures App
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Authenticated Admin Portal
  return (
    <div className="app-layout">
      <header className="app-header">
        <div className="brand-section" style={{ cursor: 'pointer' }} onClick={onExitAdmin}>
          <img src={kyorixLogo} alt="Kyorix" className="brand-logo" />
          <div>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)' }}>Access Pass Admin</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>Signed in as {adminAuth.adminId}</div>
          </div>
        </div>

        <div className="header-actions" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onExitAdmin}>
            Open Fixtures App
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="container" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {!kvConfigured && (
          <div style={{
            padding: '0.85rem 1rem',
            borderRadius: '8px',
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '0.85rem',
            fontWeight: 600
          }}>
            Local development storage mode active (no Upstash Redis / Vercel KV env vars detected). Connect Upstash Redis or Vercel KV in Vercel for cloud persistence.
          </div>
        )}

        {/* Pass Generator Card */}
        <section className="card">
          <div className="card-title">
            <span>Generate Tournament Access Pass</span>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>Server UTC Verified</span>
          </div>

          {createError && (
            <div style={{
              padding: '0.7rem 0.9rem',
              borderRadius: '8px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '0.83rem',
              fontWeight: 600,
              marginBottom: '1rem'
            }}>
              {createError}
            </div>
          )}

          {justCreatedKey && (
            <div style={{
              padding: '1rem 1.15rem',
              borderRadius: '10px',
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              marginBottom: '1.25rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.85rem'
            }}>
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#047857', textTransform: 'uppercase' }}>
                  Pass Created — {justCreatedKey.label}
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '1.2rem', fontWeight: 800, color: '#065f46', marginTop: '0.15rem', letterSpacing: '0.06em' }}>
                  {justCreatedKey.key}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleCopyText(justCreatedKey.key, 'new-key')}
                >
                  {copiedId === 'new-key' ? 'Key Copied!' : 'Copy Key'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleCopyText(buildDirectKeyUrl(justCreatedKey.key), 'new-link')}
                >
                  {copiedId === 'new-link' ? 'Link Copied!' : 'Copy Direct Link'}
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleCreatePass} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Organizer / Event Label</label>
                <input
                  type="text"
                  className="form-control"
                  value={labelInput}
                  onChange={e => setLabelInput(e.target.value)}
                  placeholder="e.g. Kukkiwon Cup 2026 - Court 1"
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Optional Custom Key</label>
                <input
                  type="text"
                  className="form-control"
                  value={customKeyInput}
                  onChange={e => setCustomKeyInput(e.target.value.toUpperCase())}
                  placeholder="Auto-generate (FIX-XXXX-XXXX)"
                  style={{ fontFamily: 'monospace', textTransform: 'uppercase' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Max Devices</label>
                <select
                  className="form-control"
                  value={maxDevices}
                  onChange={e => setMaxDevices(e.target.value)}
                >
                  <option value="1">1 Device</option>
                  <option value="2">2 Devices</option>
                  <option value="3">3 Devices</option>
                  <option value="5">5 Devices</option>
                  <option value="0">Unlimited</option>
                </select>
              </div>
            </div>

            {/* Countdown Mode */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Countdown Mode</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <button
                  type="button"
                  className={`filter-pill ${countdownMode === 'on_first_use' && selectedPreset !== 'lifetime' ? 'active' : ''}`}
                  onClick={() => {
                    setCountdownMode('on_first_use');
                    if (selectedPreset === 'lifetime') setSelectedPreset('1440');
                  }}
                >
                  Start countdown on first use
                </button>
                <button
                  type="button"
                  className={`filter-pill ${countdownMode === 'fixed_expiry' && selectedPreset !== 'lifetime' ? 'active' : ''}`}
                  onClick={() => {
                    setCountdownMode('fixed_expiry');
                    if (selectedPreset === 'lifetime') setSelectedPreset('1440');
                  }}
                >
                  Expire at specific date &amp; time
                </button>
              </div>
            </div>

            {/* Duration Presets — All 9 visible in one row */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Duration Presets</label>
              <div style={{
                display: 'flex',
                flexWrap: 'nowrap',
                gap: '0.4rem',
                overflowX: 'auto',
                paddingBottom: '4px'
              }}>
                {DURATION_PRESETS.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    className={`filter-pill ${selectedPreset === p.id ? 'active' : ''}`}
                    style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                    onClick={() => handlePresetClick(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Minutes / Fixed Expiry Input when a timed preset is active */}
            {selectedPreset !== 'lifetime' && countdownMode === 'on_first_use' && (
              <div className="form-group" style={{ marginBottom: 0, maxWidth: '280px' }}>
                <label className="form-label">Custom Duration (Minutes)</label>
                <input
                  type="number"
                  min="1"
                  className="form-control"
                  value={customMinutes}
                  onChange={e => {
                    setCustomMinutes(e.target.value);
                    const matched = DURATION_PRESETS.find(p => String(p.minutes) === e.target.value);
                    setSelectedPreset(matched ? matched.id : 'custom');
                  }}
                />
              </div>
            )}

            {selectedPreset !== 'lifetime' && countdownMode === 'fixed_expiry' && (
              <div className="form-group" style={{ marginBottom: 0, maxWidth: '300px' }}>
                <label className="form-label">Fixed Expiry Date &amp; Time (Local View → Stored UTC)</label>
                <input
                  type="datetime-local"
                  className="form-control"
                  value={fixedExpiryInput}
                  onChange={e => setFixedExpiryInput(e.target.value)}
                  required
                />
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary" disabled={createLoading}>
                {createLoading ? 'Generating Pass...' : 'Create Access Key'}
              </button>
            </div>
          </form>
        </section>

        {/* Issued Keys Management List */}
        <section className="card">
          <div className="card-title" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Issued Access Keys ({keys.length})</span>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                className="form-control"
                style={{ width: '210px', fontSize: '0.85rem' }}
                placeholder="Search key or event label..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => refreshKeys()}
                disabled={listLoading}
              >
                {listLoading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>

          <div className="filter-pills-container" style={{ marginBottom: '1rem' }}>
            {['all', 'active', 'unused', 'paused', 'revoked', 'expired'].map(st => (
              <button
                key={st}
                type="button"
                className={`filter-pill ${statusFilter === st ? 'active' : ''}`}
                onClick={() => setStatusFilter(st)}
                style={{ textTransform: 'uppercase', fontSize: '0.72rem' }}
              >
                {st}
              </button>
            ))}
          </div>

          {listError && (
            <div style={{ padding: '0.75rem', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', marginBottom: '1rem', fontSize: '0.85rem' }}>
              {listError}
            </div>
          )}

          {filteredKeys.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
              {keys.length === 0 ? 'No access keys created yet. Use the form above to generate one.' : 'No access keys match your filter.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {filteredKeys.map(k => {
                const remMs = getLiveRemainingMs(k, serverOffsetMs);
                const effectiveStatus = (k.status === 'active' && k.validityMode !== 'lifetime' && remMs !== null && remMs <= 0)
                  ? 'expired'
                  : k.status;
                const badge = getStatusBadgeStyle(effectiveStatus);
                const activeOp = busyRowOps[k.key];
                const isRowBusy = Boolean(activeOp);
                const maxDevLabel = k.maxDevices === 0 ? 'Unlimited' : String(k.maxDevices);
                const devList = Array.isArray(k.devices) ? k.devices : [];

                return (
                  <div
                    key={k.key}
                    style={{
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '1rem',
                      backgroundColor: 'var(--bg-primary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.65rem'
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
                        <span style={{ fontFamily: 'monospace', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>
                          {k.key}
                        </span>
                        <span className={badge.className}>{badge.label}</span>
                        <strong style={{ fontSize: '0.92rem', color: 'var(--text-main)' }}>{k.label}</strong>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', fontSize: '0.8rem', fontWeight: 600 }}>
                        <span className="badge badge-purple">
                          {k.validityMode === 'lifetime'
                            ? 'Lifetime'
                            : k.validityMode === 'fixed_expiry'
                              ? 'Fixed Expiry'
                              : (k.firstActivatedAt ? 'Timed (Active)' : `First Use (${k.durationMinutes}m)`)}
                        </span>
                        <span className="badge badge-gray">
                          Remaining: {formatRemainingDuration(remMs)}
                        </span>
                        <span className="badge badge-blue">
                          Devices: {devList.length} / {maxDevLabel}
                        </span>
                      </div>
                    </div>

                    {devList.length > 0 && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {devList.map((d, idx) => (
                          <span
                            key={d.deviceId || idx}
                            style={{
                              padding: '0.15rem 0.5rem',
                              backgroundColor: 'var(--bg-secondary)',
                              border: '1px solid var(--border-color)',
                              borderRadius: '4px'
                            }}
                          >
                            {d.label || 'Device'} ({new Date(d.lastSeenAt || d.firstSeenAt).toLocaleString()})
                          </span>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', paddingTop: '0.25rem' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={isRowBusy}
                        onClick={() => handleCopyText(buildDirectKeyUrl(k.key), `link-${k.key}`)}
                      >
                        {copiedId === `link-${k.key}` ? 'Copied!' : 'Copy Link'}
                      </button>

                      {effectiveStatus === 'revoked' ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isRowBusy}
                          onClick={() => handleRowOperation(k.key, 'restore')}
                        >
                          {activeOp === 'restore' ? 'Restoring...' : 'Restore'}
                        </button>
                      ) : effectiveStatus === 'paused' ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isRowBusy}
                          onClick={() => handleRowOperation(k.key, 'resume')}
                        >
                          {activeOp === 'resume' ? 'Resuming...' : 'Resume'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isRowBusy}
                          onClick={() => handleRowOperation(k.key, 'pause')}
                        >
                          {activeOp === 'pause' ? 'Pausing...' : 'Pause'}
                        </button>
                      )}

                      {k.validityMode !== 'lifetime' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isRowBusy}
                          onClick={() => handleRowOperation(k.key, 'extend', { minutes: 1440 })}
                        >
                          {activeOp === 'extend' ? 'Extending...' : '+24h'}
                        </button>
                      )}

                      {devList.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isRowBusy}
                          onClick={() => handleRowOperation(k.key, 'reset_devices')}
                        >
                          {activeOp === 'reset_devices' ? 'Resetting...' : 'Reset Devices'}
                        </button>
                      )}

                      {effectiveStatus !== 'revoked' && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={isRowBusy}
                          onClick={() => handleRowOperation(k.key, 'revoke')}
                        >
                          {activeOp === 'revoke' ? 'Revoking...' : 'Revoke'}
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={isRowBusy}
                        onClick={() => handleRowOperation(k.key, 'delete')}
                      >
                        {activeOp === 'delete' ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default AdminAccessPanel;
