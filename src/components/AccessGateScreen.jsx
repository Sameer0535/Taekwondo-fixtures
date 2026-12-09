import { useState, useEffect } from 'react';
import kyorixLogo from '../assets/kyorix-logo.png';

function AccessGateScreen({
  initialKey = '',
  initialError = '',
  lockNotice = '',
  isVerifying = false,
  onVerifyKey,
  onOpenAdmin
}) {
  const [keyInput, setKeyInput] = useState(initialKey);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (initialKey) {
      setKeyInput(initialKey.toUpperCase());
    }
  }, [initialKey]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = keyInput.trim().toUpperCase();
    if (!cleaned) {
      setLocalError('Please enter your tournament access key.');
      return;
    }
    setLocalError('');
    await onVerifyKey(cleaned);
  };

  const displayError = localError || initialError;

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
      <div className="card" style={{
        width: '100%',
        maxWidth: '460px',
        padding: '2rem',
        borderRadius: '14px',
        boxShadow: 'var(--shadow-lg)',
        border: '1px solid var(--border-color)'
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: '1.5rem' }}>
          <img
            src={kyorixLogo}
            alt="Kyorix"
            style={{ height: '54px', width: 'auto', objectFit: 'contain', marginBottom: '0.85rem' }}
          />
          <h1 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            Tournament Access Required
          </h1>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.35rem', lineHeight: 1.45 }}>
            Enter your event access key to unlock Kyorix Taekwondo Fixtures &amp; Bracket Manager.
          </p>
        </div>

        {lockNotice && (
          <div style={{
            padding: '0.75rem 0.9rem',
            borderRadius: '8px',
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '0.82rem',
            fontWeight: 600,
            marginBottom: '1rem',
            lineHeight: 1.4
          }}>
            {lockNotice}
          </div>
        )}

        {displayError && (
          <div style={{
            padding: '0.75rem 0.9rem',
            borderRadius: '8px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontSize: '0.83rem',
            fontWeight: 600,
            marginBottom: '1rem',
            lineHeight: 1.4
          }}>
            {displayError}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="access-key-input">Access Key</label>
            <input
              id="access-key-input"
              type="text"
              className="form-control"
              value={keyInput}
              onChange={(e) => {
                setKeyInput(e.target.value.toUpperCase());
                if (localError) setLocalError('');
              }}
              placeholder="e.g. FIX-A7K9-M2P4"
              autoComplete="off"
              spellCheck={false}
              disabled={isVerifying}
              style={{
                fontFamily: 'monospace',
                fontSize: '1.05rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textAlign: 'center',
                textTransform: 'uppercase',
                padding: '0.75rem'
              }}
              autoFocus
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={isVerifying}
            style={{ width: '100%', padding: '0.75rem', fontSize: '0.95rem', fontWeight: 700 }}
          >
            {isVerifying ? 'Verifying Pass...' : 'Activate & Unlock Fixtures'}
          </button>
        </form>

        <div style={{
          marginTop: '1.5rem',
          paddingTop: '1rem',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.78rem',
          color: 'var(--text-muted)'
        }}>
          <span>Server-verified pass • UTC clock</span>
          <a
            href="#/admin"
            onClick={(e) => {
              if (onOpenAdmin) {
                e.preventDefault();
                onOpenAdmin();
              }
            }}
            style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none' }}
          >
            Admin Portal
          </a>
        </div>
      </div>
    </div>
  );
}

export default AccessGateScreen;
