import React from 'react'

export default function ValidationBadge({ status }) {
  if (status === 'match') {
    return (
      <span className="badge badge-confirmed" style={{ fontSize: '0.6rem', padding: '1px 6px' }}>
        <span>✓</span> Match
      </span>
    )
  }
  if (status === 'mismatch') {
    return (
      <span className="badge badge-pending" style={{ background: 'rgba(244,63,94,0.1)', color: '#f43f5e', border: '1px solid rgba(244,63,94,0.3)', fontSize: '0.6rem', padding: '1px 6px' }}>
        <span>⚠</span> Missing
      </span>
    )
  }
  return (
    <span className="badge badge-unknown" style={{ fontSize: '0.6rem', padding: '1px 6px' }}>
      <span>?</span> N/A
    </span>
  )
}
