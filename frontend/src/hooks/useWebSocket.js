import { useEffect, useRef, useCallback } from 'react'

/**
 * useWebSocket — manages a persistent WebSocket connection for a session.
 *
 * @param {string|null} sessionId  — connect when non-null
 * @param {function}    onMessage  — callback(parsedJson)
 * @param {boolean}     active     — only connect when true
 */
export function useWebSocket(sessionId, onMessage, active = true) {
  const wsRef     = useRef(null)
  const pingRef   = useRef(null)
  const onMsgRef  = useRef(onMessage)

  // Keep callback ref current without re-subscribing
  useEffect(() => { onMsgRef.current = onMessage }, [onMessage])

  const connect = useCallback(() => {
    if (!sessionId || !active) return
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const url = `${protocol}://${window.location.host}/ws/${sessionId}`
    const ws = new WebSocket(url)

    ws.onopen = () => {
      console.log(`[WS] Connected to session ${sessionId}`)
      // Ping every 25s to keep connection alive
      pingRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send('ping')
      }, 25_000)
    }

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data)
        if (data.type !== 'pong') onMsgRef.current?.(data)
      } catch (e) {
        console.warn('[WS] Parse error:', e)
      }
    }

    ws.onerror  = (e) => console.error('[WS] Error:', e)

    ws.onclose  = () => {
      console.log(`[WS] Disconnected from ${sessionId}`)
      clearInterval(pingRef.current)
    }

    wsRef.current = ws
  }, [sessionId, active])

  useEffect(() => {
    connect()
    return () => {
      clearInterval(pingRef.current)
      wsRef.current?.close()
    }
  }, [connect])

  const disconnect = useCallback(() => {
    clearInterval(pingRef.current)
    wsRef.current?.close()
    wsRef.current = null
  }, [])

  return { disconnect }
}
