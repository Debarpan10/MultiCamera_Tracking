import React, { useState } from 'react'
import IdentityCard from './IdentityCard'
import { api } from '../services/api'

const TABS = [
  { id: 'identities', label: '🆔 Identity Map',      desc: 'Global cross-camera identities' },
  { id: 'videos',     label: '🎬 Annotated Videos',   desc: 'AI-annotated output videos'     },
  { id: 'stats',      label: '📊 Statistics',          desc: 'Session analytics'              },
]

const CAM_COLORS = {
  cam1: 'var(--cam1-color)',
  cam2: 'var(--cam2-color)',
  cam3: 'var(--cam3-color)',
  cam4: '#a855f7', // Purple
  cam5: '#f97316', // Orange
  cam6: '#ec4899', // Pink
}

export default function ResultsDashboard({ results }) {
  const [activeTab,   setActiveTab]   = useState('identities')
  const [filterClass, setFilterClass] = useState('all')
  const [filterCam,   setFilterCam]   = useState('all')
  const [sortBy,      setSortBy]      = useState('global_id')

  if (!results) return null

  const {
    global_identities = [], cam_stats = {},
    total_global_ids, cross_cam_matches, session_id,
  } = results

  // Get dynamic camera list
  const camIds = Object.keys(cam_stats).sort()
  const numUploaded = camIds.length

  // Get unique classes
  const classes = ['all', ...new Set(global_identities.map(g => g.class_name))]

  // Filter + sort
  let filtered = global_identities
  if (filterClass !== 'all') filtered = filtered.filter(g => g.class_name === filterClass)
  if (filterCam   !== 'all') filtered = filtered.filter(g => g.cam_sightings?.[filterCam])

  if (sortBy === 'global_id')     filtered = [...filtered].sort((a,b) => a.global_id - b.global_id)
  if (sortBy === 'detections')    filtered = [...filtered].sort((a,b) => b.total_detections - a.total_detections)
  if (sortBy === 'cross_cam')     filtered = [...filtered].sort((a,b) => Object.keys(b.cam_sightings).length - Object.keys(a.cam_sightings).length)

  const crossCamIdentities = global_identities.filter(g => Object.keys(g.cam_sightings).length > 1)
  const fullyValidated = global_identities.filter(g => Object.keys(g.cam_sightings).length === numUploaded)

  return (
    <div className="fade-in-up" style={{ marginTop: 28 }}>
      {/* Summary stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 24 }}>
        <StatBlock value={total_global_ids} label="Total Identities" color="var(--accent-blue)" icon="🆔" />
        <StatBlock value={cross_cam_matches} label="Matches" color="var(--status-confirmed)" icon="🔗" />
        <StatBlock value={fullyValidated.length} label="Fully Validated" color="var(--accent-cyan)" icon="✅" />
        <StatBlock
          value={Object.values(cam_stats).reduce((s,c) => s + (c.total_detections||0), 0)}
          label="Total Detections"
          color="var(--accent-purple)"
          icon="🎯"
        />
      </div>

      {/* Tab bar */}
      <div className="tabs" style={{ marginBottom: 20 }}>
        {TABS.map(t => (
          <button
            key={t.id}
            className={`tab-btn ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
            id={`tab-${t.id}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Identity Map Tab ─────────────────────────────────────── */}
      {activeTab === 'identities' && (
        <div>
          {/* Filters */}
          <div style={{
            display: 'flex', gap: 10, flexWrap: 'wrap',
            marginBottom: 18, alignItems: 'center',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="section-label">Filter:</span>
              <select
                className="select"
                value={filterClass}
                onChange={e => setFilterClass(e.target.value)}
                style={{ width: 'auto', padding: '5px 10px' }}
              >
                {classes.map(c => (
                  <option key={c} value={c}>{c === 'all' ? 'All Classes' : c}</option>
                ))}
              </select>
              <select
                className="select"
                value={filterCam}
                onChange={e => setFilterCam(e.target.value)}
                style={{ width: 'auto', padding: '5px 10px' }}
              >
                <option value="all">All Cameras</option>
                {camIds.map(cid => (
                  <option key={cid} value={cid}>{cid.toUpperCase()}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
              <span className="section-label">Sort:</span>
              <select
                className="select"
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                style={{ width: 'auto', padding: '5px 10px' }}
              >
                <option value="global_id">Global ID</option>
                <option value="detections">Most Detections</option>
                <option value="cross_cam">Cross-Cam First</option>
              </select>
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              Showing {filtered.length} of {global_identities.length}
            </span>
          </div>

          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '3rem', marginBottom: 12 }}>🔍</div>
              <div style={{ fontSize: '0.9rem' }}>No identities match the current filters.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filtered.map(identity => (
                <IdentityCard 
                  key={identity.global_id} 
                  identity={identity} 
                  numUploaded={numUploaded} 
                  sessionId={results.session_id}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Annotated Videos Tab ─────────────────────────────────── */}
      {activeTab === 'videos' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: `repeat(${numUploaded <= 3 ? numUploaded : 2}, 1fr)`,
            gap: 20 
          }}>
            {camIds.map(camId => {
              const stat = cam_stats[camId]
              const color = CAM_COLORS[camId] || 'var(--accent-blue)'
              const videoUrl = stat ? api.getAnnotatedVideoUrl(results.session_id, camId) : null
              return (
                <div key={camId} className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div style={{
                    padding: '12px 16px', borderBottom: '1px solid var(--border)',
                    background: `${color}08`,
                    display: 'flex', alignItems: 'center', gap: 10,
                    justifyContent: 'space-between',
                  }}>
                    <span style={{ fontWeight: 700, color, fontSize: '0.88rem' }}>
                      📹 {camId.toUpperCase()} — Annotated
                    </span>
                    {stat && (
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                        {stat.unique_local_tracks} tracks · {stat.processing_time_sec?.toFixed(1)}s
                      </span>
                    )}
                  </div>
                  <div style={{ padding: 12 }}>
                    {videoUrl ? (
                      <>
                        <video
                          className="video-player"
                          src={videoUrl}
                          controls
                          preload="metadata"
                          id={`video-${camId}`}
                        />
                        <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
                          <a
                            href={videoUrl}
                            download={`${camId}_annotated.mp4`}
                            className="btn btn-secondary"
                            style={{ fontSize: '0.72rem', padding: '5px 12px', flex: 1, justifyContent: 'center' }}
                            onClick={e => e.stopPropagation()}
                          >
                            ⬇ Download
                          </a>
                        </div>
                      </>
                    ) : (
                      <div style={{
                        height: 180, display: 'flex', alignItems: 'center',
                        justifyContent: 'center', color: 'var(--text-muted)',
                        fontSize: '0.8rem', flexDirection: 'column', gap: 8,
                      }}>
                        <span style={{ fontSize: '2rem' }}>🎬</span>
                        No video for {camId}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Statistics Tab ───────────────────────────────────────── */}
      {activeTab === 'stats' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Per-camera stats */}
          <div className="glass-card" style={{ padding: '20px 24px' }}>
            <h4 style={{ marginBottom: 16, fontWeight: 700 }}>Per-Camera Processing Summary</h4>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {['Camera','Frames','Detections','Unique Tracks','Proc. Time'].map(h => (
                      <th key={h} style={{
                        padding: '8px 12px', textAlign: 'left',
                        color: 'var(--text-muted)', fontSize: '0.68rem',
                        textTransform: 'uppercase', letterSpacing: '0.08em',
                      }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {camIds.map(camId => {
                    const s = cam_stats[camId]
                    const color = CAM_COLORS[camId] || 'var(--accent-blue)'
                    return (
                      <tr key={camId} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '10px 12px' }}>
                          <span style={{ fontWeight: 700, color }}>{camId.toUpperCase()}</span>
                        </td>
                        {s ? (
                          <>
                            <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>
                              {s.processed_frames}/{s.total_frames}
                            </td>
                            <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>
                              {s.total_detections}
                            </td>
                            <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>
                              <span style={{
                                background: `${color}18`, border: `1px solid ${color}44`,
                                borderRadius: 999, padding: '2px 8px', fontWeight: 700, color,
                              }}>
                                {s.unique_local_tracks}
                              </span>
                            </td>
                            <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>
                              {s.processing_time_sec?.toFixed(1)}s
                            </td>
                          </>
                        ) : (
                          <td colSpan={4} style={{ padding: '10px 12px', color: 'var(--text-muted)' }}>
                             — Not processed
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* New: Final Match Summary Section */}
          <div className="glass-card" style={{ padding: '20px 24px', marginBottom: 20 }}>
            <h4 style={{ marginBottom: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 }}>
              🛡️ Confirmed Match Highlights
            </h4>
            {fullyValidated.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No identities confirmed across all cameras yet.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14 }}>
                {fullyValidated.map(identity => {
                  const hue = (identity.global_id * 67) % 360
                  return (
                    <div key={identity.global_id} style={{
                      padding: '16px 20px', borderRadius: 16,
                      background: 'rgba(16,233,140,0.06)',
                      border: '1px solid rgba(16,233,140,0.2)',
                      display: 'flex', flexDirection: 'column', gap: 10
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{
                          width: 36, height: 36, borderRadius: 12,
                          background: `hsl(${hue},70%,20%)`,
                          border: `2px solid hsl(${hue},70%,50%)`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '0.9rem', fontWeight: 800, color: '#fff',
                        }}>
                          {identity.global_id}
                        </div>
                        <div>
                          <div style={{ fontSize: '0.95rem', fontWeight: 700, textTransform: 'capitalize' }}>
                            {identity.class_name} Match
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            Verified in all {numUploaded} cameras
                          </div>
                        </div>
                      </div>

                      {/* Display/Edit Description */}
                      <div style={{ marginTop: 4 }}>
                        {identity.description ? (
                          <div style={{ 
                            fontSize: '0.85rem', fontStyle: 'italic', color: 'var(--status-confirmed)',
                            padding: '10px 14px', background: 'rgba(16,233,140,0.1)', borderRadius: 10,
                            borderLeft: '3px solid var(--status-confirmed)'
                          }}>
                            "{identity.description}"
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                            No visual description provided.
                          </div>
                        )}
                        <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
                           <span style={{ fontSize: '0.65rem', opacity: 0.6 }}>
                             Use the Identity list below to edit descriptions.
                           </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Cross-cam identity breakdown */}
          <div className="glass-card" style={{ padding: '20px 24px' }}>
            <h4 style={{ marginBottom: 16, fontWeight: 700 }}>Cross-Camera Identity Breakdown</h4>
            {crossCamIdentities.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No cross-camera matches found. Try lowering the ReID similarity threshold.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {crossCamIdentities.map(identity => {
                  const hue = (identity.global_id * 67) % 360
                  const camList = Object.keys(identity.cam_sightings).sort()
                  return (
                    <div key={identity.global_id} style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 14px', borderRadius: 10,
                      background: 'rgba(255,255,255,0.02)',
                      border: '1px solid var(--border)',
                    }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: 8,
                        background: `hsl(${hue},60%,20%)`,
                        border: `1px solid hsl(${hue},60%,45%)`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.8rem', fontWeight: 800,
                        color: `hsl(${hue},70%,65%)`,
                        flexShrink: 0,
                      }}>
                        #{identity.global_id}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.82rem', textTransform: 'capitalize' }}>
                            {identity.class_name}
                          </span>
                          {camList.map(c => (
                            <span key={c} className={`badge badge-${c}`} style={{ background: CAM_COLORS[c], border: 'none' }}>
                              {c.toUpperCase()}
                            </span>
                          ))}
                        </div>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          {identity.total_detections} total frames across {camList.length} cameras
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                        {camList.map(c => {
                          const s = identity.cam_sightings[c]
                          return (
                            <div key={c} style={{ textAlign: 'center' }}>
                              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: CAM_COLORS[c] || 'var(--text-primary)' }}>
                                {(s.similarity_score * 100).toFixed(0)}%
                              </div>
                              <div style={{ fontSize: '0.55rem', color: 'var(--text-muted)' }}>{c}</div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function StatBlock({ value, label, color, icon }) {
  return (
    <div className="stat-card glass-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{
          fontSize: '1.4rem',
          width: 36, height: 36, borderRadius: 8,
          background: `${color}18`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>{icon}</span>
        <div>
          <div className="stat-value gradient-text">{value ?? '—'}</div>
          <div className="stat-label">{label}</div>
        </div>
      </div>
    </div>
  )
}
