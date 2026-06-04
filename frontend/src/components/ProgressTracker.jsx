import React, { useEffect, useRef } from 'react'

const CAM_COLORS = {
  cam1: 'var(--cam1-color)',
  cam2: 'var(--cam2-color)',
  cam3: 'var(--cam3-color)',
  cam4: '#a855f7',
  cam5: '#f97316',
  cam6: '#ec4899',
}

export default function ProgressTracker({ status, logs, progressMap, numCameras = 3 }) {
  const logRef = useRef(null)
  
  const camIds = []
  for (let i = 1; i <= numCameras; i++) camIds.push(`cam${i}`)

  // Auto-scroll log to bottom
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight
    }
  }, [logs])

  const isProcessing = status === 'processing'
  const isDone       = status === 'done'

  if (status === 'idle' && logs.length === 0) return null

  return (
    <div className="glass-card fade-in-up" style={{ padding: '22px 24px', marginTop: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        {isProcessing && <span className="dot-live" />}
        <h3 style={{ fontWeight: 700, margin: 0 }}>
          {isProcessing ? 'Processing Live' : isDone ? '✅ Analysis Complete' : 'Progress Log'}
        </h3>
      </div>

      {/* Per-camera progress bars */}
      {camIds.map(camId => {
        const prog = progressMap[camId]
        if (!prog) return null
        const color = CAM_COLORS[camId]
        return (
          <div key={camId} style={{ marginBottom: 14 }}>
            <div style={{
              display: 'flex', justifyContent: 'space-between',
              alignItems: 'center', marginBottom: 5,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                  fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase',
                  letterSpacing: '0.08em', color,
                }}>{camId}</span>
                {prog.dets != null && (
                  <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                    {prog.dets} detections · {prog.gids || 0} global IDs
                  </span>
                )}
              </div>
              <span className="mono" style={{ fontSize: '0.72rem', color }}>
                {prog.pct?.toFixed(0)}%
                {prog.frame != null && (
                  <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>
                    {prog.frame}/{prog.total} frames
                  </span>
                )}
              </span>
            </div>
            <div className="progress-bar">
              <div
                className="progress-bar-fill"
                style={{
                  width: `${prog.pct || 0}%`,
                  background: `linear-gradient(90deg, ${color}, ${color}99)`,
                }}
              />
            </div>
          </div>
        )
      })}

      {/* Log console */}
      <div className="section-label" style={{ marginBottom: 8, marginTop: 4 }}>Event Log</div>
      <div className="log-console" ref={logRef}>
        {logs.map((log, i) => (
          <p key={i} className={`log-line ${log.type}`}>
            <span style={{ color: 'var(--text-muted)', marginRight: 8, userSelect: 'none' }}>
              {new Date(log.ts).toTimeString().slice(0, 8)}
            </span>
            {log.text}
          </p>
        ))}
        {isProcessing && (
          <p className="log-line info" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{
              display: 'inline-block', width: 10, height: 10,
              borderRadius: '50%',
              border: '2px solid rgba(148,163,184,0.3)',
              borderTopColor: 'var(--text-secondary)',
              animation: 'spin 0.8s linear infinite',
            }} />
            awaiting updates…
          </p>
        )}
      </div>

      {/* Summary stats on done */}
      {isDone && Object.keys(progressMap).length > 0 && (
        <div style={{
          marginTop: 16, display: 'grid',
          gridTemplateColumns: `repeat(${Math.min(numCameras, 3)}, 1fr)`, gap: 10,
        }}>
          {camIds.map(camId => {
            const prog = progressMap[camId]
            if (!prog) return null
            const color = CAM_COLORS[camId]
            return (
              <div key={camId} style={{
                padding: '10px 14px', borderRadius: 10,
                background: 'rgba(255,255,255,0.03)',
                border: `1px solid ${color}22`,
              }}>
                <div style={{ fontSize: '0.65rem', color, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>
                  {camId}
                </div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {prog.dets || 0}
                </div>
                <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>detections</div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
