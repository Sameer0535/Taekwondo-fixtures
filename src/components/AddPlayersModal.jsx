import { useState } from 'react';
import { COUNTRY_LIST } from '../utils/countries';

/**
 * Modal for adding one or multiple players directly into the currently viewed division/bracket sheet.
 */
function AddPlayersModal({ division, onClose, onAddPlayers }) {
  const [mode, setMode] = useState('single'); // 'single' | 'bulk'
  const [name, setName] = useState('');
  const [club, setClub] = useState('');
  const [country, setCountry] = useState('IND');
  const [bulkText, setBulkText] = useState('');
  const [feedback, setFeedback] = useState(null);

  if (!division) return null;

  const countries = COUNTRY_LIST.filter(c => c.noc !== 'KM' && c.noc !== 'EE');

  const submitEntries = (entries, closeAfter = false) => {
    if (!entries || entries.length === 0) return;
    const res = onAddPlayers(division, entries);
    if (res && res.cancelled) return;
    if (res && res.ok === false) {
      setFeedback({ type: 'error', text: res.message || 'Could not add player(s).' });
      return;
    }

    if (closeAfter) {
      onClose();
      return;
    }

    setName('');
    setBulkText('');
    setFeedback({
      type: 'success',
      text: `Added ${entries.length} ${entries.length === 1 ? 'player' : 'players'} to bracket.`
    });
  };

  const handleSingleSubmit = (e, closeAfter = true) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    submitEntries(
      [{ name: trimmed, club: club.trim() || 'Independent', country }],
      closeAfter
    );
  };

  const handleBulkSubmit = (e) => {
    e.preventDefault();
    const entries = bulkText
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const parts = line.split(',').map(p => p.trim());
        return {
          name: parts[0],
          club: parts[1] || 'Independent',
          country: (parts[2] || country || 'IND').toUpperCase()
        };
      })
      .filter(entry => Boolean(entry.name));

    if (entries.length === 0) {
      setFeedback({ type: 'error', text: 'Enter at least one player (e.g. "Aarav Sharma, Lions TKD").' });
      return;
    }
    submitEntries(entries, true);
  };

  return (
    <div
      className="modal-overlay no-print"
      onClick={(e) => e.target.classList.contains('modal-overlay') && onClose()}
    >
      <div className="modal-content" style={{ maxWidth: '480px' }}>
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0 }}>Add Player to Bracket</h3>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              {division.name} ({division.count} currently)
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{
                border: 'none',
                backgroundColor: mode === 'single' ? 'var(--blue-comp)' : 'transparent',
                color: mode === 'single' ? '#ffffff' : 'var(--text-color)'
              }}
              onClick={() => { setMode('single'); setFeedback(null); }}
            >
              Single Player
            </button>
            <button
              type="button"
              className="btn btn-sm"
              style={{
                border: 'none',
                backgroundColor: mode === 'bulk' ? 'var(--blue-comp)' : 'transparent',
                color: mode === 'bulk' ? '#ffffff' : 'var(--text-color)'
              }}
              onClick={() => { setMode('bulk'); setFeedback(null); }}
            >
              Bulk Add (Multiple)
            </button>
          </div>

          {feedback && (
            <div
              style={{
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                fontSize: '0.82rem',
                fontWeight: 600,
                backgroundColor: feedback.type === 'error' ? '#fef2f2' : '#ecfdf5',
                color: feedback.type === 'error' ? '#b91c1c' : '#047857',
                border: `1px solid ${feedback.type === 'error' ? '#fecaca' : '#a7f3d0'}`
              }}
            >
              {feedback.text}
            </div>
          )}

          {mode === 'single' ? (
            <form onSubmit={(e) => handleSingleSubmit(e, true)} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Player Name *</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Enter full name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Academy / Club</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Tigers TKD Academy"
                  value={club}
                  onChange={e => setClub(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Country / Flag</label>
                <select
                  className="form-control"
                  value={country}
                  onChange={e => setCountry(e.target.value)}
                >
                  <option value="none">No Flag</option>
                  {countries.map(c => (
                    <option key={c.noc} value={c.noc}>{c.name} ({c.noc})</option>
                  ))}
                </select>
              </div>

              <div className="modal-footer" style={{ padding: '0.75rem 0 0', marginTop: '0.25rem', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!name.trim()}
                  onClick={(e) => handleSingleSubmit(e, false)}
                >
                  Add &amp; Add Another
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={!name.trim()}>
                  Add Player
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleBulkSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">
                  Players List (Format: <em>Name, Academy</em> — one per line)
                </label>
                <textarea
                  className="form-control"
                  rows="5"
                  style={{ fontFamily: 'monospace', fontSize: '0.84rem' }}
                  placeholder={'Aarav Sharma, Tigers TKD\nRohan Verma, Apex Martial Arts'}
                  value={bulkText}
                  onChange={e => setBulkText(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="modal-footer" style={{ padding: '0.75rem 0 0', marginTop: '0.25rem', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={!bulkText.trim()}>
                  Add Players to Bracket
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default AddPlayersModal;
