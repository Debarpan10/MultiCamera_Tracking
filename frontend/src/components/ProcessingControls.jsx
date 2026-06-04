import React, { useState } from 'react'

const MODELS = [
  { value: 'n', label: 'Nano',   desc: 'Fastest · Lower accuracy',   icon: '⚡' },
  { value: 's', label: 'Small',  desc: 'Balanced · Recommended',     icon: '⚖️' },
  { value: 'm', label: 'Medium', desc: 'Highest accuracy · Slower',  icon: '🎯' },
]

const AVAILABLE_CLASSES = [
  { id: 0, label: 'Person', icon: '👤' },
  { id: 1, label: 'Bicycle', icon: '🚲' },
  { id: 2, label: 'Car', icon: '🚗' },
  { id: 3, label: 'Motorcycle', icon: '🏍️' },
  { id: 5, label: 'Bus', icon: '🚌' },
  { id: 7, label: 'Truck', icon: '🚚' },
  { id: 15, label: 'Cat', icon: '🐱' },
  { id: 16, label: 'Dog', icon: '🐶' },
  { id: 24, label: 'Backpack', icon: '🎒' },
  { id: 26, label: 'Handbag', icon: '👜' },
  { id: 28, label: 'Suitcase', icon: '🧳' },
]


export default function ProcessingControls({ onStart, onReset, status, uploads }) {
  const [modelSize,     setModelSize]     = useState('s')
  const [confThreshold, setConfThreshold] = useState(0.25)
  const [reidThreshold, setReidThreshold] = useState(0.55)
  const [targetClasses, setTargetClasses] = useState([0, 1, 2, 3, 5, 7])

  const hasAnyUpload = Object.values(uploads).some(Boolean)
  const isProcessing  = status === 'processing'
  const isDone        = status === 'done'


  const handleStart = () => {
    if (!hasAnyUpload) return
    onStart(modelSize, confThreshold, reidThreshold, targetClasses)
  }

  return (
    <div className="glass-card" style={{ padding: '22px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h3 style={{ fontWeight: 700, marginBottom: 2 }}>Analysis Configuration</h3>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Configure the detection and ReID parameters before running
          </p>
        </div>
        {(isDone || hasAnyUpload) && (
          <button
            className="btn btn-danger"
            onClick={onReset}
            disabled={isProcessing}
            style={{ fontSize: '0.78rem', padding: '7px 16px' }}
          >
            🗑 Reset Session
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        {/* Left column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Model selector */}
          <div>
            <div className="section-label" style={{ marginBottom: 10 }}>YOLO26 ONNX Model</div>
            <select
              className="select"
              value={modelSize}
              onChange={(e) => setModelSize(e.target.value)}
              disabled={isProcessing}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                fontSize: '0.85rem',
                border: '1px solid var(--border)',
                background: 'rgba(255,255,255,0.03)',
                color: 'var(--text-primary)',
                opacity: isProcessing ? 0.5 : 1,
                cursor: isProcessing ? 'not-allowed' : 'pointer',
              }}
            >
              {MODELS.map(m => (
                <option key={m.value} value={m.value}>
                  {m.icon} {m.label} ({m.desc})
                </option>
              ))}
            </select>
          </div>

          {/* Target Classes selector */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div className="section-label" style={{ margin: 0 }}>Target Classes</div>
              <div style={{ display: 'flex', gap: 6, opacity: isProcessing ? 0.5 : 1, pointerEvents: isProcessing ? 'none' : 'auto' }}>
                <button 
                  className="btn btn-ghost" 
                  style={{ padding: '2px 6px', fontSize: '0.65rem' }}
                  onClick={() => setTargetClasses(AVAILABLE_CLASSES.map(c => c.id))}
                >Select All</button>
                <button 
                  className="btn btn-ghost" 
                  style={{ padding: '2px 6px', fontSize: '0.65rem' }}
                  onClick={() => setTargetClasses([0])} // keep person at least
                >Clear</button>
              </div>
            </div>
            <div style={{
              display: 'flex', flexWrap: 'wrap', gap: 8,
              opacity: isProcessing ? 0.5 : 1,
              pointerEvents: isProcessing ? 'none' : 'auto'
            }}>
              {AVAILABLE_CLASSES.map(cls => {
                const isSelected = targetClasses.includes(cls.id)
                return (
                  <div
                    key={cls.id}
                    onClick={() => {
                      if (isSelected) {
                        if (targetClasses.length > 1) {
                          setTargetClasses(prev => prev.filter(c => c !== cls.id))
                        }
                      } else {
                        setTargetClasses(prev => [...prev, cls.id])
                      }
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 20,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      border: `1px solid ${isSelected ? 'var(--accent-blue)' : 'var(--border)'}`,
                      background: isSelected ? 'rgba(45, 136, 255, 0.15)' : 'rgba(255,255,255,0.03)',
                      color: isSelected ? '#fff' : 'var(--text-muted)',
                      transition: 'all 0.2s',
                    }}
                  >
                    {cls.icon} {cls.label}
                  </div>
                )
              })}
            </div>
          </div>

        </div>

        {/* Right column — sliders */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <SliderControl
            label="Detection Confidence"
            value={confThreshold}
            onChange={setConfThreshold}
            min={0.1} max={0.95} step={0.05}
            disabled={isProcessing}
            color="var(--accent-blue)"
            description="Minimum YOLO detection confidence"
          />
          <SliderControl
            label="ReID Similarity Threshold"
            value={reidThreshold}
            onChange={setReidThreshold}
            min={0.1} max={0.99} step={0.05}
            disabled={isProcessing}
            color="var(--accent-cyan)"
            description="Minimum cosine similarity for cross-camera match"
          />

          {/* Upload status pill */}
          <div style={{
            padding: '10px 14px', borderRadius: 10,
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid var(--border)',
          }}>
            <div className="section-label" style={{ marginBottom: 8 }}>Upload Status</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {['cam1','cam2','cam3'].map((c, i) => {
                const up = uploads[c]
                return (
                  <div key={c} style={{
                    flex: 1, textAlign: 'center',
                    padding: '6px 4px', borderRadius: 8,
                    background: up ? 'rgba(16,233,140,0.08)' : 'rgba(255,255,255,0.02)',
                    border: `1px solid ${up ? 'rgba(16,233,140,0.3)' : 'var(--border)'}`,
                  }}>
                    <div style={{ fontSize: '0.9rem' }}>{up ? '✅' : '⬜'}</div>
                    <div style={{
                      fontSize: '0.6rem', fontWeight: 700,
                      color: up ? 'var(--status-confirmed)' : 'var(--text-muted)',
                      textTransform: 'uppercase',
                    }}>Cam {i+1}</div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Action button */}
      <div style={{ marginTop: 22, display: 'flex', justifyContent: 'center' }}>
        {isProcessing ? (
          <button className="btn btn-primary btn-lg glow-pulse" disabled style={{ minWidth: 260 }}>
            <span style={{
              width: 18, height: 18, borderRadius: '50%',
              border: '2px solid rgba(255,255,255,0.3)',
              borderTopColor: '#fff',
              display: 'inline-block',
              animation: 'spin 0.7s linear infinite',
            }} />
            Analyzing Multi-Camera Feeds…
          </button>
        ) : isDone ? (
          <button
            className="btn btn-secondary btn-lg"
            onClick={() => onStart(modelSize, confThreshold, reidThreshold, targetClasses)}
            disabled={!hasAnyUpload}
            style={{ minWidth: 260 }}
          >
            🔄 Re-run Analysis
          </button>
        ) : (
          <button
            className="btn btn-primary btn-lg"
            onClick={handleStart}
            disabled={Object.values(uploads).filter(Boolean).length < Object.keys(uploads).length}
            style={{ minWidth: 260 }}
          >
            🚀 Start Multi-Cam Analysis
          </button>
        )}
      </div>

      {!hasAnyUpload && (
        <p style={{ textAlign: 'center', marginTop: 10, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
          Upload at least one camera video to begin
        </p>
      )}
    </div>
  )
}

function SliderControl({ label, value, onChange, min, max, step, disabled, color, description }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div>
          <div className="section-label">{label}</div>
          <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: 2 }}>{description}</div>
        </div>
        <span className="mono" style={{ fontSize: '0.85rem', fontWeight: 700, color }}>{value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={min} max={max} step={step}
        value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        disabled={disabled}
        style={{
          '--range-pct': `${pct}%`,
          width: '100%', cursor: disabled ? 'not-allowed' : 'pointer',
          accentColor: color,
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3 }}>
        <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>{min}</span>
        <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>{max}</span>
      </div>
    </div>
  )
}
