import React, { useState, useCallback, useRef } from 'react'

const CAM_CONFIG = {
  cam1: { label: 'Camera 1', color: 'var(--cam1-color)', bg: 'rgba(79,142,247,0.08)', icon: '📷' },
  cam2: { label: 'Camera 2', color: 'var(--cam2-color)', bg: 'rgba(16,233,140,0.08)',  icon: '🎥' },
  cam3: { label: 'Camera 3', color: 'var(--cam3-color)', bg: 'rgba(249,115,22,0.08)',  icon: '📹' },
}

function formatBytes(mb) {
  return mb < 1 ? `${(mb * 1024).toFixed(0)} KB` : `${mb.toFixed(1)} MB`
}

export default function CameraUploadCard({ camId, uploadInfo, onFile, disabled }) {
  const [dragging, setDragging] = useState(false)
  const [localFile, setLocalFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef(null)
  const cfg = CAM_CONFIG[camId]

  const handleFile = useCallback(async (file) => {
    if (!file || !file.type.startsWith('video/')) {
      alert('Please select a video file (.mp4, .avi, .mov, .mkv)')
      return
    }
    setLocalFile(file)
    setUploading(true)
    try {
      await onFile(camId, file)
    } finally {
      setUploading(false)
    }
  }, [camId, onFile])

  const onDrop = useCallback((e) => {
    e.preventDefault(); setDragging(false)
    const f = e.dataTransfer.files?.[0]
    if (f) handleFile(f)
  }, [handleFile])

  const onInputChange = useCallback((e) => {
    const f = e.target.files?.[0]
    if (f) handleFile(f)
  }, [handleFile])

  const hasUpload = !!uploadInfo
  const borderColor = hasUpload ? cfg.color : dragging ? cfg.color : undefined

  return (
    <div className="glass-card fade-in-up" style={{ padding: 0, overflow: 'hidden' }}>
      {/* Header stripe */}
      <div style={{
        padding: '14px 18px',
        background: cfg.bg,
        borderBottom: `1px solid ${cfg.color}22`,
        display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <div style={{
          width: 34, height: 34, borderRadius: 8,
          background: `${cfg.color}22`,
          border: `1px solid ${cfg.color}44`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '1rem',
        }}>
          {cfg.icon}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: cfg.color }}>{cfg.label}</div>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
            {camId === 'cam1' ? 'Primary Source' : camId === 'cam2' ? 'Validation View' : 'Confirmation View'}
          </div>
        </div>
        {hasUpload && (
          <div style={{
            padding: '2px 9px', borderRadius: 999,
            background: 'rgba(16,233,140,0.15)',
            border: '1px solid rgba(16,233,140,0.3)',
            fontSize: '0.65rem', color: 'var(--status-confirmed)', fontWeight: 700,
          }}>✓ UPLOADED</div>
        )}
      </div>

      {/* Upload zone */}
      <div style={{ padding: '16px' }}>
        <div
          className={`upload-zone ${dragging ? 'drag-over' : ''} ${hasUpload ? 'has-file' : ''}`}
          style={{ borderColor, minHeight: 140 }}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => !disabled && inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            accept="video/*,.mp4,.avi,.mov,.mkv,.webm"
            onChange={onInputChange}
            disabled={disabled || uploading}
            style={{ display: 'none' }}
          />

          {uploading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 40, height: 40, borderRadius: '50%',
                border: `3px solid ${cfg.color}33`,
                borderTopColor: cfg.color,
                animation: 'spin 0.8s linear infinite',
              }} />
              <span style={{ color: cfg.color, fontWeight: 600, fontSize: '0.82rem' }}>Uploading…</span>
            </div>
          ) : hasUpload ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div style={{ fontSize: '2rem' }}>✅</div>
              <div style={{ fontWeight: 700, color: 'var(--status-confirmed)', fontSize: '0.85rem' }}>
                {localFile?.name || 'Video Uploaded'}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                Click or drop to replace
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 52, height: 52, borderRadius: 14,
                background: `${cfg.color}15`, border: `1px dashed ${cfg.color}55`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1.5rem',
              }}>🎬</div>
              <div style={{ fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                Drop video here or <span style={{ color: cfg.color }}>browse</span>
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                MP4 · AVI · MOV · MKV — max 500 MB
              </div>
            </div>
          )}
        </div>

        {/* Metadata strip */}
        {hasUpload && (
          <div style={{
            marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6,
          }}>
            {[
              { label: 'Duration', value: uploadInfo.duration_seconds != null ? `${uploadInfo.duration_seconds.toFixed(1)}s` : '—' },
              { label: 'FPS',      value: uploadInfo.fps != null ? `${uploadInfo.fps.toFixed(0)} fps` : '—' },
              { label: 'Size',     value: uploadInfo.file_size_mb != null ? formatBytes(uploadInfo.file_size_mb) : '—' },
            ].map(({ label, value }) => (
              <div key={label} style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border)',
                borderRadius: 8, padding: '7px 10px', textAlign: 'center',
              }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: cfg.color }}>{value}</div>
                <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
              </div>
            ))}
            {uploadInfo.resolution && (
              <div style={{
                gridColumn: '1 / -1',
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid var(--border)',
                borderRadius: 8, padding: '6px 10px',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Resolution</span>
                <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{uploadInfo.resolution}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
