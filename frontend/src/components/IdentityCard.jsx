import React, { useState } from 'react'
import ValidationBadge from './ValidationBadge'

const CAM_COLORS = {
  cam1: 'var(--cam1-color)',
  cam2: 'var(--cam2-color)',
  cam3: 'var(--cam3-color)',
  cam4: '#a855f7',
  cam5: '#f97316',
  cam6: '#ec4899',
}

const CLASS_EMOJI = {
  person: '🧍', car: '🚗', truck: '🚚', motorcycle: '🏍️', bicycle: '🚲',
}

function scoreColor(v) {
  if (v >= 0.8) return 'var(--status-confirmed)'
  if (v >= 0.55) return 'var(--status-pending)'
  return 'var(--status-unknown)'
}

export default function IdentityCard({ identity, numUploaded = 3, sessionId }) {
  const [expanded, setExpanded] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [descValue, setDescValue] = useState(identity.description || '')

  const {
    global_id, class_name, first_seen_cam,
    cam_sightings, total_detections, confirmed_cameras, description: originalDesc,
  } = identity

  const handleSaveDescription = async (e) => {
    e.stopPropagation();
    try {
      const resp = await fetch(`/api/results/${sessionId}/identities/${global_id}?description=${encodeURIComponent(descValue)}`, {
        method: 'PUT'
      })
      if (resp.ok) {
        setIsEditing(false)
      }
    } catch (err) {
      console.error("Failed to update description:", err)
    }
  }

  const camKeys       = Object.keys(cam_sightings)
  const isMatch       = camKeys.length === numUploaded
  
  // Calculate consistency metrics
  const avgConfidences = camKeys.map(k => cam_sightings[k].avg_confidence || 0)
  const meanConf       = avgConfidences.reduce((a, b) => a + b, 0) / (avgConfidences.length || 1)
  const isConsistent   = avgConfidences.length > 1 && avgConfidences.every(v => Math.abs(v - meanConf) < 0.15) && meanConf > 0.65
  
  // Find potential occlusions (low frame count relative to others)
  const frameCounts    = camKeys.map(k => cam_sightings[k].frame_count || 0)
  const maxFrames      = Math.max(...frameCounts, 1)
  const potentialOccl  = camKeys.filter(k => cam_sightings[k].frame_count < maxFrames * 0.4)
  
  // Create camera list based on numUploaded
  const allCams = []
  for (let i = 1; i <= numUploaded; i++) allCams.push(`cam${i}`)

  // Avatar color based on global_id
  const hue       = (global_id * 67) % 360
  const avatarBg  = `hsl(${hue}, 70%, 20%)`
  const avatarBdr = `hsl(${hue}, 70%, 50%)`

  return (
    <div
      className={`glass-card fade-in-up ${expanded ? 'expanded' : ''}`}
      style={{
        padding: '16px 18px', cursor: 'pointer',
        borderColor: isMatch ? 'rgba(16,233,140,0.4)' : 'rgba(255,255,255,0.08)',
        boxShadow: isMatch ? '0 0 15px rgba(16,233,140,0.1)' : undefined,
        transition: 'all 0.22s',
      }}
      onClick={() => setExpanded(p => !p)}
    >
      {/* Card Header (Row) */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        {/* Avatar/ID Circle */}
        <div className="id-avatar" style={{
          background: avatarBg,
          border: `2px solid ${avatarBdr}`,
          color: avatarBdr,
          fontSize: '0.9rem',
          flexShrink: 0,
        }}>
          {CLASS_EMOJI[class_name] || '🧍'}
        </div>

        {/* Identity Main Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            <span style={{
              fontWeight: 800, fontSize: '0.95rem',
              background: `hsl(${hue}, 70%, 60%)`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              Global ID #{global_id}
            </span>
            <span style={{
              fontSize: '0.7rem', fontWeight: 600, textTransform: 'capitalize',
              color: 'var(--text-secondary)',
            }}>
              {class_name}
            </span>

            {/* Description Editor / Value */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 100%', marginTop: 2 }}>
              {isEditing ? (
                <div style={{ display: 'flex', gap: 6, flex: 1 }} onClick={e => e.stopPropagation()}>
                  <input 
                    type="text" 
                    value={descValue}
                    onChange={e => setDescValue(e.target.value)}
                    className="input"
                    style={{ fontSize: '0.75rem', padding: '4px 10px', height: 'auto', flex: 1 }}
                    autoFocus
                  />
                  <button className="btn btn-primary" onClick={handleSaveDescription} style={{ padding: '2px 10px', fontSize: '0.65rem' }}>Save</button>
                  <button className="btn btn-secondary" onClick={() => setIsEditing(false)} style={{ padding: '2px 10px', fontSize: '0.65rem' }}>Cancel</button>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {descValue ? (
                    <div style={{
                      fontSize: '0.82rem', color: 'var(--status-confirmed)', 
                      fontWeight: 600, fontStyle: 'italic',
                      padding: '4px 10px', background: 'rgba(16,233,140,0.06)',
                      borderRadius: 8, borderLeft: '3px solid var(--status-confirmed)',
                    }}>
                      "{descValue}"
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>No visual description provided.</span>
                  )}
                  <button 
                    className="btn btn-ghost" 
                    onClick={(e) => { e.stopPropagation(); setIsEditing(true); }}
                    style={{ padding: '2px 6px', opacity: 0.6, fontSize: '0.65rem' }}
                  >
                    ✏️ Edit
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Status Badges */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {isMatch ? (
              <span className="badge badge-match">✓ MATCH (All Cameras)</span>
            ) : (
              <span className="badge badge-mismatch">⚠ MISMATCH ({camKeys.length}/{numUploaded})</span>
            )}

            {isConsistent && (
              <span className="badge badge-consistent">⚡ CONSISTENT</span>
            )}

            {potentialOccl.length > 0 && (
              <span className="badge badge-warning">🧱 OCCLUDED?</span>
            )}
          </div>

          {/* Camera Presence Strip */}
          <div style={{ display: 'flex', gap: 24, alignItems: 'center', marginTop: 12 }}>
            <div className="cam-strip">
              {allCams.map(c => {
                const s = cam_sightings[c]
                const color = CAM_COLORS[c] || 'var(--accent-blue)'
                return (
                  <div key={c} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <div className="cam-dot" style={{
                      color, borderColor: s ? color : 'var(--border)',
                      background: s ? `${color}18` : 'transparent',
                      opacity: s ? 1 : 0.3,
                    }}>
                      {c.slice(-1)}
                    </div>
                    {s && <ValidationBadge status={s.validation_status} />}
                  </div>
                )
              })}
            </div>

            <div style={{ marginLeft: 'auto' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                First seen: <span style={{ color: CAM_COLORS[first_seen_cam] }}>{first_seen_cam?.toUpperCase()}</span>
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                {total_detections} total frames · {camKeys.length} cameras
              </div>
            </div>
          </div>
        </div>

        {/* Expand chevron */}
        <div style={{
          color: 'var(--text-muted)', fontSize: '0.9rem',
          transform: expanded ? 'rotate(180deg)' : 'none',
          transition: 'transform 0.2s', flexShrink: 0, marginTop: 2,
        }}>▾</div>
      </div>

      {/* Expanded Detail View */}
      {expanded && (
        <div style={{ marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
          {allCams.map(camId => {
            const s = cam_sightings[camId]
            const color = CAM_COLORS[camId] || 'var(--accent-blue)'
            
            if (!s) return (
              <div key={camId} className="cam-sighting-row mismatch">
                <div className="cam-dot small">{camId.slice(-1)}</div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{camId.toUpperCase()} — Not detected</span>
                <ValidationBadge status="mismatch" />
              </div>
            )

            return (
              <div key={camId} className="cam-sighting-row" style={{ background: `${color}08`, border: `1px solid ${color}22` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <div className="cam-dot small" style={{ color, borderColor: color }}>{camId.slice(-1)}</div>
                  <span style={{ fontWeight: 700, color, fontSize: '0.82rem' }}>{camId.toUpperCase()}</span>
                  <ValidationBadge status={s.validation_status} />
                  <span style={{ marginLeft: 'auto', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                    {s.frame_count} frames · Local IDs: {s.local_track_ids?.join(', ')}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 14 }}>
                  <div>
                    <div className="label-row">CONFIDENCE <span>{((s.avg_confidence || 0) * 100).toFixed(0)}%</span></div>
                    <div className="score-bar-track"><div className="score-bar-fill" style={{ width: `${(s.avg_confidence || 0) * 100}%`, background: color }} /></div>
                  </div>
                  <div>
                    <div className="label-row">SIMILARITY <span>{((s.similarity_score || 0) * 100).toFixed(0)}%</span></div>
                    <div className="score-bar-track"><div className="score-bar-fill" style={{ width: `${(s.similarity_score || 0) * 100}%`, background: scoreColor(s.similarity_score || 0) }} /></div>
                  </div>
                </div>

                {s.thumbnail_paths?.length > 0 && (
                  <div className="thumbnail-strip">
                    {s.thumbnail_paths.map((src, i) => (
                      <img key={i} src={src} alt="crop" className="thumbnail-img" onError={e => { e.target.style.display = 'none' }} />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
