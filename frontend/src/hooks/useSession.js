import { useState, useCallback } from 'react'
import { api } from '../services/api'

const INITIAL_UPLOADS = { cam1: null, cam2: null, cam3: null }

/**
 * useSession — manages the full lifecycle:
 *   upload → process → poll results
 */
export function useSession() {
  const [numCameras,    setNumCameras]    = useState(3)
  const [sessionId,      setSessionId]      = useState(null)
  
  // Compute initial uploads based on numCameras
  const getInitialUploads = (n) => {
    const up = {}
    for (let i = 1; i <= n; i++) up[`cam${i}`] = null
    return up
  }

  const [uploads,        setUploads]        = useState(() => getInitialUploads(3))
  const [status,         setStatus]         = useState('idle')
  const [error,          setError]          = useState(null)
  const [results,        setResults]        = useState(null)
  const [logs,           setLogs]           = useState([])
  const [progressMap,    setProgressMap]    = useState({})

  const addLog = useCallback((text, type = 'info') => {
    setLogs(prev => [...prev.slice(-200), { text, type, ts: Date.now() }])
  }, [])

  const changeNumCameras = useCallback((n) => {
    setNumCameras(n)
    setUploads(getInitialUploads(n))
    setSessionId(null)
    setStatus('idle')
    setResults(null)
    setProgressMap({})
    addLog(`Changed grid to ${n} cameras. Session reset.`, 'info')
  }, [addLog])

  /* ── Upload one camera ──────────────────────────────────────────── */
  const uploadCamera = useCallback(async (camId, file, existingSessionId) => {
    setError(null)
    addLog(`Uploading ${camId}: ${file.name}`, 'info')
    try {
      const resp = await api.uploadVideo(camId, file, existingSessionId)
      setSessionId(resp.session_id)
      setUploads(prev => ({ ...prev, [camId]: resp }))
      addLog(
        `${camId} uploaded — ${resp.duration_seconds?.toFixed(1)}s @ ${resp.fps?.toFixed(0)}fps  ${resp.resolution}`,
        'success'
      )
      return resp.session_id
    } catch (e) {
      setError(e.message)
      addLog(`Upload failed for ${camId}: ${e.message}`, 'error')
      throw e
    }
  }, [addLog])

  /* ── Start processing ───────────────────────────────────────────── */
  const startProcessing = useCallback(async (modelSize, confThreshold, reidThreshold, targetClasses) => {
    if (!sessionId) { setError('No session — upload at least one video first.'); return }
    setStatus('processing')
    setError(null)
    
    // Send only the camera IDs that are actually in the current grid
    const camIds = Object.keys(uploads)
    
    addLog(`Starting pipeline — cams: ${camIds.length}, model: ${modelSize}`, 'stage')
    try {
      await api.startProcessing({
        session_id: sessionId,
        model_size: modelSize,
        conf_threshold: confThreshold,
        reid_threshold: reidThreshold,
        target_classes: targetClasses,
        cam_ids: camIds,
      })
    } catch (e) {
      setStatus('error')
      setError(e.message)
      addLog(`Pipeline start failed: ${e.message}`, 'error')
    }
  }, [sessionId, uploads, addLog])

  /* ── Handle WebSocket message ───────────────────────────────────── */
  const handleWsMessage = useCallback((msg) => {
    if (msg.type === 'progress') {
      const text = msg.message || `${msg.stage} — ${msg.cam_id || ''}`
      const logType = msg.stage?.startsWith('done') ? 'success'
                    : msg.stage?.startsWith('starting') ? 'stage'
                    : 'info'
      addLog(text, logType)

      if (msg.cam_id && msg.progress_pct != null) {
        setProgressMap(prev => ({
          ...prev,
          [msg.cam_id]: {
            pct:   msg.progress_pct,
            frame: msg.frame_idx,
            total: msg.total_frames,
            dets:  msg.detections_count,
            gids:  msg.global_ids_count,
          },
        }))
      }
    }

    if (msg.type === 'result') {
      addLog('✓ Pipeline complete! Fetching results…', 'success')
      setStatus('done')
      api.getResults(sessionId).then(r => {
        if (r.status !== 'processing') setResults(r)
      }).catch(e => addLog(`Results fetch error: ${e.message}`, 'error'))
    }

    if (msg.type === 'error') {
      setStatus('error')
      setError(msg.message)
      addLog(`Error: ${msg.message}`, 'error')
    }
  }, [sessionId, addLog])

  /* ── Reset ──────────────────────────────────────────────────────── */
  const reset = useCallback(async () => {
    if (sessionId) {
      try { await api.deleteSession(sessionId) } catch (_) {}
    }
    setSessionId(null)
    setUploads(getInitialUploads(numCameras))
    setStatus('idle')
    setError(null)
    setResults(null)
    setLogs([])
    setProgressMap({})
  }, [sessionId, numCameras])

  return {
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
    addLog,
  }
}
