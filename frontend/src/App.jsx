import React, { useCallback } from 'react'
import Header from './components/Header'
import CameraUploadCard from './components/CameraUploadCard'
import ProcessingControls from './components/ProcessingControls'
import ProgressTracker from './components/ProgressTracker'
import ResultsDashboard from './components/ResultsDashboard'
import { useSession } from './hooks/useSession'
import { useWebSocket } from './hooks/useWebSocket'

export default function App() {
  const {
    numCameras,
    changeNumCameras,
    sessionId,
    uploads,
    status,
    error,
    results,
    logs,
    progressMap,
    uploadCamera,
    startProcessing,
    handleWsMessage,
    reset,
  } = useSession()

  // Connect WebSocket when we have a session and are processing
  useWebSocket(
    sessionId,
    handleWsMessage,
    status === 'processing' || status === 'done',
  )

  // Shared session_id across all camera uploads
  const handleCameraFile = useCallback(async (camId, file) => {
    // Pass current sessionId so all cameras go into the same session
    await uploadCamera(camId, file, sessionId)
  }, [uploadCamera, sessionId])

  const handleStart = useCallback((modelSize, conf, reid, classes) => {
    startProcessing(modelSize, conf, reid, classes)
  }, [startProcessing])

  const isProcessing = status === 'processing'
  const isDone       = status === 'done'

  // Determine grid columns
  const gridCols = numCameras <= 3 ? 3 : numCameras === 4 ? 2 : 3

  return (
    <div className="app-layout">
      {/* Background ambient glows */}
      <div className="bg-glow bg-glow-1" />
      <div className="bg-glow bg-glow-2" />

      {/* Header */}
      <Header sessionId={sessionId} status={status} />

      {/* Main content */}
      <main className="main-content" style={{ position: 'relative', zIndex: 1 }}>

        {/* ── Hero section ─────────────────────────────────────────── */}
        <div style={{ textAlign: 'center', padding: '24px 0 20px', marginBottom: 8 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '5px 16px', borderRadius: 999,
            background: 'rgba(79,142,247,0.08)',
            border: '1px solid rgba(79,142,247,0.2)',
            marginBottom: 18, fontSize: '0.72rem',
            color: 'var(--accent-blue)', fontWeight: 600, letterSpacing: '0.06em',
          }}>
            <span className="dot-live" />
            STRICT MULTI-CAMERA PEDESTRIAN RE-IDENTIFICATION
          </div>

          <h1 style={{ marginBottom: 14, letterSpacing: '-0.04em' }}>
            <span className="gradient-text">Match vs Mismatch</span>{' '}
            <span style={{ color: 'var(--text-primary)' }}>Validation</span>
          </h1>

          <p style={{
            color: 'var(--text-secondary)', fontSize: '0.95rem',
            maxWidth: 680, margin: '0 auto', lineHeight: 1.7,
          }}>
            Upload recordings from multiple synchronized cameras. An identity is flagged as a 
            <strong style={{ color: 'var(--status-confirmed)', marginLeft: 4 }}>MATCH</strong> only if detected 
            in every single camera feed. Otherwise, it is a mismatch.
          </p>
        </div>

        {/* ── Camera Grid Selection ──────────────────────────────────── */}
        <section style={{ marginBottom: 28, display: 'flex', justifyContent: 'center' }}>
          <div className="glass-card" style={{ padding: '12px 24px', display: 'flex', alignItems: 'center', gap: 20 }}>
            <div>
              <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
                Select Camera Grid
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {[2, 3, 4, 5, 6].map(n => (
                  <button
                    key={n}
                    onClick={() => changeNumCameras(n)}
                    disabled={isProcessing}
                    style={{
                      width: 36, height: 36, borderRadius: 8,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.85rem', fontWeight: 700,
                      background: numCameras === n ? 'var(--accent-blue)' : 'rgba(255,255,255,0.03)',
                      color: numCameras === n ? '#fff' : 'var(--text-secondary)',
                      border: `1px solid ${numCameras === n ? 'var(--accent-blue)' : 'var(--border)'}`,
                      cursor: isProcessing ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ width: 1, height: 40, background: 'var(--border)' }} />
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: 220, lineHeight: 1.4 }}>
              <strong>{numCameras} cameras</strong> selected. You must upload a unique video for each slot.
            </div>
          </div>
        </section>

        {/* ── Camera Upload Grid ────────────────────────────────────── */}
        <section style={{ marginBottom: 22 }}>
          <div style={{
            display: 'flex', alignItems: 'center',
            justifyContent: 'space-between', marginBottom: 14,
          }}>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 2 }}>
                Step 1 — Upload Camera Recordings
              </h2>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Cameras will be processed sequentially to build and validate the global identity gallery
              </p>
            </div>
            {Object.values(uploads).filter(Boolean).length > 0 && (
              <span style={{
                padding: '4px 12px', borderRadius: 999,
                background: 'rgba(16,233,140,0.1)',
                border: '1px solid rgba(16,233,140,0.25)',
                fontSize: '0.72rem', fontWeight: 700, color: 'var(--status-confirmed)',
              }}>
                {Object.values(uploads).filter(Boolean).length}/{numCameras} uploaded
              </span>
            )}
          </div>

          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
            gap: 16 
          }}>
            {Object.keys(uploads).map(camId => (
              <CameraUploadCard
                key={camId}
                camId={camId}
                uploadInfo={uploads[camId]}
                onFile={handleCameraFile}
                disabled={isProcessing}
              />
            ))}
          </div>
        </section>

        {/* ── Analysis Configuration ────────────────────────────────── */}
        <section style={{ marginBottom: 4 }}>
          <div style={{ marginBottom: 14 }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 2 }}>
              Step 2 — Configure &amp; Run Analysis
            </h2>
            <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              Select the YOLO model size and ReID thresholds, then launch the pipeline
            </p>
          </div>
          <ProcessingControls
            uploads={uploads}
            status={status}
            onStart={handleStart}
            onReset={reset}
          />
        </section>

        {/* ── Error banner ──────────────────────────────────────────── */}
        {error && (
          <div style={{
            marginTop: 16, padding: '14px 18px', borderRadius: 12,
            background: 'rgba(244,63,94,0.08)',
            border: '1px solid rgba(244,63,94,0.3)',
            display: 'flex', gap: 12, alignItems: 'flex-start',
          }}>
            <span style={{ fontSize: '1.2rem', flexShrink: 0 }}>⚠️</span>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--accent-red)', marginBottom: 2 }}>Error</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{error}</div>
            </div>
          </div>
        )}

        {/* ── Live Progress ─────────────────────────────────────────── */}
        <ProgressTracker
          status={status}
          logs={logs}
          progressMap={progressMap}
          numCameras={numCameras}
        />

        {/* ── Results Dashboard ─────────────────────────────────────── */}
        {isDone && results && (
          <section style={{ marginTop: 32 }}>
            <div style={{
              display: 'flex', alignItems: 'center',
              justifyContent: 'space-between', marginBottom: 16,
            }}>
              <div>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 2 }}>
                  Step 3 — Results &amp; Validation
                </h2>
                <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {results.total_global_ids} global identities found ·{' '}
                  {results.cross_cam_matches} cross-camera matches confirmed
                </p>
              </div>
              <span style={{
                padding: '6px 16px', borderRadius: 999,
                background: 'var(--grad-brand)', fontSize: '0.75rem',
                fontWeight: 700, color: '#fff',
                boxShadow: '0 0 20px rgba(79,142,247,0.3)',
              }}>
                ✓ Analysis Complete
              </span>
            </div>
            <ResultsDashboard results={results} />
          </section>
        )}

        {/* ── Empty state when idle ─────────────────────────────────── */}
        {status === 'idle' && Object.values(uploads).every(v => !v) && (
          <div style={{
            marginTop: 40, textAlign: 'center',
            padding: '50px 20px', color: 'var(--text-muted)',
          }}>
            <div style={{ fontSize: '3.5rem', marginBottom: 16 }}>🎬</div>
            <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
              Start by uploading your camera recordings above
            </div>
            <div style={{ fontSize: '0.78rem', maxWidth: 420, margin: '0 auto', lineHeight: 1.7 }}>
              Each camera slot is independent — you can use 1, 2, or all 3 cameras.
              The pipeline runs sequentially: Cam 1 builds the identity gallery, then
              Cam 2 &amp; 3 validate matches.
            </div>
          </div>
        )}

        {/* ── Footer ───────────────────────────────────────────────── */}
        <footer style={{
          marginTop: 60, paddingTop: 20,
          borderTop: '1px solid var(--border)',
          textAlign: 'center',
          fontSize: '0.68rem', color: 'var(--text-muted)',
        }}>
          MultiCam ReID Tracker · YOLO26 + OSNet · FastAPI + React
          {sessionId && (
            <span className="mono" style={{ marginLeft: 12, color: 'var(--text-muted)' }}>
              Session: {sessionId}
            </span>
          )}
        </footer>
      </main>
    </div>
  )
}
