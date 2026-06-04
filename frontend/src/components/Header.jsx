import React from 'react'

export default function Header({ sessionId, status }) {
  const statusColor = {
    idle:       'var(--text-muted)',
    uploading:  'var(--status-pending)',
    processing: 'var(--accent-cyan)',
    done:       'var(--status-confirmed)',
    error:      'var(--accent-red)',
  }[status] || 'var(--text-muted)'

  const statusLabel = {
    idle:       'Ready',
    uploading:  'Uploading…',
    processing: 'Processing',
    done:       'Complete',
    error:      'Error',
  }[status] || 'Ready'

  return (
    <header style={{
      position: 'sticky', top: 0, zIndex: 100,
      background: 'rgba(8,12,24,0.85)',
      backdropFilter: 'blur(24px)',
      WebkitBackdropFilter: 'blur(24px)',
      borderBottom: '1px solid var(--border)',
      padding: '0 24px',
    }}>
      <div style={{
        maxWidth: 1440, margin: '0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        height: 64,
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: 'var(--grad-brand)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.2rem', boxShadow: '0 0 20px rgba(79,142,247,0.4)',
          }}>
            🎯
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1rem', letterSpacing: '-0.02em' }}>
              <span className="gradient-text">MultiCam</span>
              <span style={{ color: 'var(--text-primary)' }}> ReID Tracker</span>
            </div>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              Multi-Camera Re-Identification System
            </div>
          </div>
        </div>

        {/* Center — session badge */}
        {sessionId && (
          <div style={{
            background: 'rgba(79,142,247,0.08)',
            border: '1px solid rgba(79,142,247,0.2)',
            borderRadius: 8, padding: '4px 14px',
            display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Session</span>
            <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent-blue)' }}>
              {sessionId.slice(0, 8)}…
            </span>
          </div>
        )}

        {/* Right — status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {status === 'processing' && <span className="dot-live" />}
            <span style={{ fontSize: '0.78rem', color: statusColor, fontWeight: 600 }}>
              {statusLabel}
            </span>
          </div>
          <div style={{
            padding: '4px 12px',
            background: 'rgba(16,233,140,0.08)',
            border: '1px solid rgba(16,233,140,0.2)',
            borderRadius: 999, fontSize: '0.68rem',
            color: 'var(--status-confirmed)', fontWeight: 700,
            letterSpacing: '0.06em',
          }}>
            YOLO26 + OSNet ReID
          </div>
        </div>
      </div>
    </header>
  )
}
