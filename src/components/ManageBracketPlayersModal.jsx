import { useState, useMemo } from 'react';
import { getBracketSlotList } from '../utils/bracketBuilder';

/**
 * Popup listing all athletes in the currently viewed bracket so the operator can
 * delete an athlete, place/swap them into a specific Round 1 slot, or move across Group-4 pools.
 */
function ManageBracketPlayersModal({
  division,
  rounds,
  siblingGroups = [],
  onClose,
  onPlacePlayer,
  onMoveToGroup,
  onDeletePlayer
}) {
  const [selectedTargets, setSelectedTargets] = useState({});
  const [targetGroups, setTargetGroups] = useState({});
  const [feedback, setFeedback] = useState(null);

  const slots = useMemo(() => getBracketSlotList(rounds), [rounds]);

  const slotByCompId = useMemo(() => {
    const map = {};
    slots.forEach(s => {
      if (s.competitor?.id) {
        map[s.competitor.id] = s;
      }
    });
    return map;
  }, [slots]);

  if (!division) return null;

  const athletes = division.competitors || [];
  const otherGroups = (siblingGroups || []).filter(g => g.id !== division.id);

  const handlePlace = (compId) => {
    const val = selectedTargets[compId];
    if (!val) return;
    const [targetMatchId, targetSide] = val.split('|');
    const res = onPlacePlayer(division.id, compId, targetMatchId, targetSide);
    if (res?.ok) {
      setFeedback({ type: 'success', text: 'Updated athlete placement in bracket.' });
    } else if (!res?.cancelled) {
      setFeedback({ type: 'error', text: res?.error || 'Could not place athlete there.' });
    }
  };

  const handleMoveGroup = (compId) => {
    const targetDivId = targetGroups[compId] || otherGroups[0]?.id;
    if (!targetDivId || !onMoveToGroup) return;
    const res = onMoveToGroup(division.id, compId, targetDivId);
    if (res?.ok) {
      setFeedback({ type: 'success', text: res.message || 'Moved athlete to selected group.' });
    } else if (!res?.cancelled) {
      setFeedback({ type: 'error', text: res?.error || 'Could not move athlete to that group.' });
    }
  };

  const handleDelete = (comp) => {
    if (!window.confirm(`Delete "${comp.name}" from ${division.name}?`)) return;
    const res = onDeletePlayer(division.id, comp.id);
    if (res?.ok) {
      setFeedback({ type: 'success', text: `Removed "${comp.name}".` });
      if (res.emptied) {
        onClose();
      }
    } else if (!res?.cancelled) {
      setFeedback({ type: 'error', text: res?.error || 'Failed to delete athlete.' });
    }
  };

  return (
    <div
      className="modal-overlay no-print"
      onClick={(e) => e.target.classList.contains('modal-overlay') && onClose()}
    >
      <div className="modal-content" style={{ maxWidth: '680px', width: '95%' }}>
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0 }}>Manage Athletes in Bracket</h3>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              {division.name} • {athletes.length} {athletes.length === 1 ? 'Athlete' : 'Athletes'}
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '72vh', overflowY: 'auto' }}>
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

          {athletes.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
              No athletes currently in this bracket.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {athletes.map((comp, idx) => {
                const currentSlot = slotByCompId[comp.id];
                const currentSlotValue = currentSlot ? `${currentSlot.matchId}|${currentSlot.side}` : '';
                const selectVal = selectedTargets[comp.id] ?? currentSlotValue;
                const moveTargetGroupVal = targetGroups[comp.id] || otherGroups[0]?.id || '';

                return (
                  <div
                    key={comp.id}
                    style={{
                      padding: '0.7rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      backgroundColor: '#f8fafc',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.65rem'
                    }}
                  >
                    <div style={{ minWidth: '170px', flex: '1 1 180px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>#{idx + 1}</span>
                        <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>{comp.name}</strong>
                        {currentSlot && (
                          <span className="badge badge-blue" style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem' }}>
                            Match {currentSlot.matchNo} • {currentSlot.side === 'p1' ? 'Blue' : 'Red'}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                        {comp.club || 'Independent'}{comp.country && comp.country !== 'none' ? ` • ${comp.country}` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                      {slots.length > 1 && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          <select
                            className="form-control"
                            style={{ width: 'auto', minWidth: '165px', maxWidth: '220px', fontSize: '0.76rem', padding: '0.25rem 0.45rem' }}
                            value={selectVal}
                            disabled={currentSlot?.isLocked}
                            onChange={(e) => setSelectedTargets(prev => ({ ...prev, [comp.id]: e.target.value }))}
                          >
                            {slots.map(s => {
                              const val = `${s.matchId}|${s.side}`;
                              const occupant = s.competitor
                                ? (s.competitor.id === comp.id ? '(Current)' : `Swap w/ ${s.competitor.name}`)
                                : '(Open Slot)';
                              return (
                                <option key={val} value={val} disabled={s.isLocked}>
                                  M{s.matchNo} {s.side === 'p1' ? 'Blue' : 'Red'} — {occupant}
                                </option>
                              );
                            })}
                          </select>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.75rem', padding: '0.25rem 0.55rem' }}
                            disabled={currentSlot?.isLocked || !selectVal || selectVal === currentSlotValue}
                            onClick={() => handlePlace(comp.id)}
                            title="Place athlete into selected bracket slot"
                          >
                            Place
                          </button>
                        </div>
                      )}

                      {otherGroups.length > 0 && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          <select
                            className="form-control"
                            style={{ width: 'auto', minWidth: '120px', fontSize: '0.76rem', padding: '0.25rem 0.45rem' }}
                            value={moveTargetGroupVal}
                            onChange={(e) => setTargetGroups(prev => ({ ...prev, [comp.id]: e.target.value }))}
                          >
                            {otherGroups.map(og => (
                              <option key={og.id} value={og.id}>
                                Group {og.groupIndex} ({og.count}/4)
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.75rem', padding: '0.25rem 0.55rem' }}
                            onClick={() => handleMoveGroup(comp.id)}
                            title="Move athlete to selected Group-4 pool"
                          >
                            Move
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        style={{ fontSize: '0.75rem', padding: '0.25rem 0.55rem' }}
                        onClick={() => handleDelete(comp)}
                        title="Delete athlete from this bracket and roster"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

export default ManageBracketPlayersModal;
