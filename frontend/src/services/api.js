/* ═══════════════ services/api.js ═══════════════ */

const BASE = '/api'

export const api = {
  /* ── Health ─────────────────────────────────── */
  health: () => fetch(`${BASE}/health`).then(r => r.json()),

  /* ── Upload ─────────────────────────────────── */
  uploadVideo: async (camId, file, sessionId = null) => {
    const form = new FormData()
    form.append('file', file)
    if (sessionId) form.append('session_id', sessionId)

    const res = await fetch(`${BASE}/upload/${camId}`, {
      method: 'POST',
      body: form,
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Upload failed: ${res.status}`)
    }
    return res.json()
  },

  /* ── Process ────────────────────────────────── */
  startProcessing: async (payload) => {
    const res = await fetch(`${BASE}/process/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Process start failed: ${res.status}`)
    }
    return res.json()
  },

  getSessionStatus: (sessionId) =>
    fetch(`${BASE}/process/session/${sessionId}/status`).then(r => r.json()),

  /* ── Results ────────────────────────────────── */
  getResults: async (sessionId) => {
    const res = await fetch(`${BASE}/results/${sessionId}`)
    if (res.status === 202) return { status: 'processing' }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Results fetch failed: ${res.status}`)
    }
    return res.json()
  },

  getAnnotatedVideoUrl: (sessionId, camId) =>
    `${BASE}/results/${sessionId}/video/${camId}`,

  /* ── Delete session ─────────────────────────── */
  deleteSession: (sessionId) =>
    fetch(`${BASE}/session/${sessionId}`, { method: 'DELETE' }).then(r => r.json()),
}
