import { useState } from 'react';

function evaluateRounds(r1B, r1R, r2B, r2R, r3B, r3R) {
  const pairs = [
    [r1B, r1R],
    [r2B, r2R],
    [r3B, r3R]
  ];
  let blueRounds = 0;
  let redRounds = 0;
  let hasAnyEntered = false;

  for (const [bRaw, rRaw] of pairs) {
    if (bRaw === '' || rRaw === '' || bRaw === null || rRaw === null) continue;
    const b = Number(bRaw);
    const r = Number(rRaw);
    if (Number.isNaN(b) || Number.isNaN(r)) continue;
    hasAnyEntered = true;
    if (b > r) blueRounds++;
    else if (r > b) redRounds++;
  }
  return { blueRounds, redRounds, hasAnyEntered };
}

function MatchModal({ match, onClose, onSave, onClear }) {
  const {
    p1,
    p2,
    score1: initScore1,
    score2: initScore2,
    winnerId: initWinnerId,
    winType: initWinType,
    roundScores: initRoundScores,
    status: initStatus
  } = match;

  const [score1, setScore1] = useState(initScore1 !== null && initScore1 !== undefined ? initScore1 : 0);
  const [score2, setScore2] = useState(initScore2 !== null && initScore2 !== undefined ? initScore2 : 0);
  const [winnerId, setWinnerId] = useState(initWinnerId || '');
  const [winType, setWinType] = useState(initWinType || 'PTS');

  // Round scores state (WT Best of 3 Rounds)
  const [r1Blue, setR1Blue] = useState(initRoundScores?.[0]?.blue ?? '');
  const [r1Red, setR1Red] = useState(initRoundScores?.[0]?.red ?? '');
  const [r2Blue, setR2Blue] = useState(initRoundScores?.[1]?.blue ?? '');
  const [r2Red, setR2Red] = useState(initRoundScores?.[1]?.red ?? '');
  const [r3Blue, setR3Blue] = useState(initRoundScores?.[2]?.blue ?? '');
  const [r3Red, setR3Red] = useState(initRoundScores?.[2]?.red ?? '');

  const handleRoundChange = (field, rawValue) => {
    const val = rawValue === '' ? '' : Number(rawValue);
    const next = { r1Blue, r1Red, r2Blue, r2Red, r3Blue, r3Red, [field]: val };

    if (field === 'r1Blue') setR1Blue(val);
    else if (field === 'r1Red') setR1Red(val);
    else if (field === 'r2Blue') setR2Blue(val);
    else if (field === 'r2Red') setR2Red(val);
    else if (field === 'r3Blue') setR3Blue(val);
    else if (field === 'r3Red') setR3Red(val);

    if (winType === 'PTS' || winType === 'PTG') {
      const { blueRounds, redRounds, hasAnyEntered } = evaluateRounds(
        next.r1Blue, next.r1Red, next.r2Blue, next.r2Red, next.r3Blue, next.r3Red
      );
      if (hasAnyEntered) {
        setScore1(blueRounds);
        setScore2(redRounds);
        if (blueRounds >= 2 && p1) {
          setWinnerId(p1.id);
        } else if (redRounds >= 2 && p2) {
          setWinnerId(p2.id);
        }
      }
    }
  };

  const hasP1 = !!p1;
  const hasP2 = !!p2;
  const bothReady = hasP1 && hasP2;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!bothReady && winType !== 'WDR' && winType !== 'DSQ') {
      alert('Both competitors must be determined before recording a match result.');
      return;
    }
    if (!winnerId) {
      alert('Please select a winner before saving.');
      return;
    }

    const roundScores = [
      { blue: r1Blue === '' ? null : Number(r1Blue), red: r1Red === '' ? null : Number(r1Red) },
      { blue: r2Blue === '' ? null : Number(r2Blue), red: r2Red === '' ? null : Number(r2Red) },
      { blue: r3Blue === '' ? null : Number(r3Blue), red: r3Red === '' ? null : Number(r3Red) }
    ];
    const hasRoundData = roundScores.some(r => r.blue !== null || r.red !== null);

    onSave(winnerId, Number(score1), Number(score2), winType, hasRoundData ? roundScores : null);
  };

  if (!hasP1 && !hasP2) {
    return (
      <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && onClose()}>
        <div className="modal-content">
          <div className="modal-header">
            <h3>Match Pending</h3>
            <button type="button" className="modal-close" onClick={onClose}>&times;</button>
          </div>
          <div className="modal-body" style={{ textAlign: 'center', padding: '2rem' }}>
            <p style={{ color: 'var(--text-muted)' }}>This match does not have any competitors yet. Complete earlier rounds first.</p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && onClose()}>
      <div className="modal-content">
        <div className="modal-header">
          <h3>Record Match Result {match.matchNo ? `(Match #${match.matchNo})` : ''}</h3>
          <button type="button" className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {!bothReady && (
                <div style={{
                  padding: '0.65rem 0.9rem',
                  borderRadius: '6px',
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  fontSize: '0.82rem',
                  fontWeight: 600
                }}>
                  Waiting for opponent (TBD) from the previous round before normal scoring.
                </div>
              )}

              {/* Competitors and Scores */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                {/* Blue Corner */}
                <div style={{
                  backgroundColor: 'var(--blue-comp-bg)',
                  border: `1.5px solid ${winnerId === p1?.id ? 'var(--blue-comp)' : 'var(--blue-comp-border)'}`,
                  padding: '0.9rem',
                  borderRadius: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem',
                  position: 'relative'
                }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--blue-comp)', fontWeight: 'bold', textTransform: 'uppercase' }}>Blue Corner</div>
                  <strong style={{ fontSize: '1.05rem' }}>{p1 ? p1.name : 'TBD'}</strong>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p1?.club || '-'}</div>

                  {p1 && (
                    <div style={{ marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Rounds / Score:</span>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        style={{ width: '64px', padding: '0.25rem 0.45rem', fontWeight: 800, color: 'var(--blue-comp)', borderColor: 'var(--blue-comp-border)' }}
                        value={score1}
                        onChange={e => setScore1(e.target.value === '' ? 0 : Number(e.target.value))}
                      />
                    </div>
                  )}
                </div>

                {/* Red Corner */}
                <div style={{
                  backgroundColor: 'var(--red-comp-bg)',
                  border: `1.5px solid ${winnerId === p2?.id ? 'var(--red-comp)' : 'var(--red-comp-border)'}`,
                  padding: '0.9rem',
                  borderRadius: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem',
                  position: 'relative'
                }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--red-comp)', fontWeight: 'bold', textTransform: 'uppercase' }}>Red Corner</div>
                  <strong style={{ fontSize: '1.05rem' }}>{p2 ? p2.name : 'TBD'}</strong>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p2?.club || '-'}</div>

                  {p2 && (
                    <div style={{ marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Rounds / Score:</span>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        style={{ width: '64px', padding: '0.25rem 0.45rem', fontWeight: 800, color: 'var(--red-comp)', borderColor: 'var(--red-comp-border)' }}
                        value={score2}
                        onChange={e => setScore2(e.target.value === '' ? 0 : Number(e.target.value))}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Round scores input panel */}
              <div style={{
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                padding: '1rem',
                backgroundColor: 'var(--bg-tertiary)'
              }}>
                <h4 style={{ margin: '0 0 0.85rem 0', fontSize: '0.9rem', fontWeight: 700 }}>
                  Round Scores (Best of 3 — Optional)
                </h4>

                <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr', gap: '0.75rem', alignItems: 'center', fontWeight: 'bold', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.45rem', marginBottom: '0.5rem' }}>
                  <div>Round</div>
                  <div style={{ color: 'var(--blue-comp)' }}>Blue Corner</div>
                  <div style={{ color: 'var(--red-comp)' }}>Red Corner</div>
                </div>

                {/* Round 1 */}
                <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr', gap: '0.75rem', alignItems: 'center', marginBottom: '0.6rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 'bold' }}>Round 1</div>
                  <input
                    type="number"
                    min="0"
                    placeholder="Points"
                    className="form-control"
                    style={{ borderColor: 'var(--blue-comp-border)' }}
                    value={r1Blue}
                    onChange={e => handleRoundChange('r1Blue', e.target.value)}
                    disabled={winType === 'WDR' || winType === 'DSQ'}
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Points"
                    className="form-control"
                    style={{ borderColor: 'var(--red-comp-border)' }}
                    value={r1Red}
                    onChange={e => handleRoundChange('r1Red', e.target.value)}
                    disabled={winType === 'WDR' || winType === 'DSQ'}
                  />
                </div>

                {/* Round 2 */}
                <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr', gap: '0.75rem', alignItems: 'center', marginBottom: '0.6rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 'bold' }}>Round 2</div>
                  <input
                    type="number"
                    min="0"
                    placeholder="Points"
                    className="form-control"
                    style={{ borderColor: 'var(--blue-comp-border)' }}
                    value={r2Blue}
                    onChange={e => handleRoundChange('r2Blue', e.target.value)}
                    disabled={winType === 'WDR' || winType === 'DSQ'}
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Points"
                    className="form-control"
                    style={{ borderColor: 'var(--red-comp-border)' }}
                    value={r2Red}
                    onChange={e => handleRoundChange('r2Red', e.target.value)}
                    disabled={winType === 'WDR' || winType === 'DSQ'}
                  />
                </div>

                {/* Round 3 */}
                <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr', gap: '0.75rem', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 'bold' }}>Round 3</div>
                  <input
                    type="number"
                    min="0"
                    placeholder="Points"
                    className="form-control"
                    style={{ borderColor: 'var(--blue-comp-border)' }}
                    value={r3Blue}
                    onChange={e => handleRoundChange('r3Blue', e.target.value)}
                    disabled={winType === 'WDR' || winType === 'DSQ'}
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Points"
                    className="form-control"
                    style={{ borderColor: 'var(--red-comp-border)' }}
                    value={r3Red}
                    onChange={e => handleRoundChange('r3Red', e.target.value)}
                    disabled={winType === 'WDR' || winType === 'DSQ'}
                  />
                </div>
              </div>

              {/* Victory Type */}
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Victory Method</label>
                <select className="form-control" value={winType} onChange={e => setWinType(e.target.value)}>
                  <option value="PTS">Points (PTS) - Normal score-based win</option>
                  <option value="PTG">Points Gap (PTG) - Win by 15 points margin</option>
                  <option value="SUP">Superiority (SUP) - Referee decision / active play</option>
                  <option value="WDR">Withdrawal (WDR) - Injured or retired during match</option>
                  <option value="DSQ">Disqualification (DSQ) - Misconduct or max warnings</option>
                </select>
              </div>

              {/* Winner Selector */}
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Declared Winner</label>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  {p1 && (
                    <button
                      type="button"
                      className={`btn ${winnerId === p1.id ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ flex: 1, backgroundColor: winnerId === p1.id ? 'var(--blue-comp)' : '' }}
                      onClick={() => setWinnerId(p1.id)}
                    >
                      Blue: {p1.name}
                    </button>
                  )}
                  {p2 && (
                    <button
                      type="button"
                      className={`btn ${winnerId === p2.id ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ flex: 1, backgroundColor: winnerId === p2.id ? 'var(--red-comp)' : '' }}
                      onClick={() => setWinnerId(p2.id)}
                    >
                      Red: {p2.name}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
            <div>
              {initStatus === 'completed' && onClear && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    if (window.confirm('Clear this match result and reset any dependent next-round matches?')) {
                      onClear();
                    }
                  }}
                >
                  Clear Result
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.65rem' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!bothReady && winType !== 'WDR' && winType !== 'DSQ'}
              >
                Save Result
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default MatchModal;
