import React, { useMemo } from 'react'
import { charsToKB, summarizeLocalStorage } from '@shared-contracts/storageReport.js'

const cell = { padding: '4px 8px', borderBottom: '1px solid #e4e4e7', textAlign: 'left' }

/** Hub `?storage` diagnostic: how much this browser has saved for the site, by game. */
export default function StorageReport() {
  const report = useMemo(() => summarizeLocalStorage(), [])
  const base = import.meta.env.BASE_URL
  const { lastCleanup, lastWriteFailure } = report

  return (
    <div
      style={{
        fontFamily: 'system-ui, sans-serif',
        padding: '24px',
        maxWidth: '560px',
        margin: '0 auto',
        userSelect: 'text',
        WebkitUserSelect: 'text',
      }}
    >
      <h1 style={{ fontSize: '1.2rem' }}>Saved data in this browser</h1>
      <p>
        {report.keys} entries, about <b>{report.totalKB} KB</b>. Browsers usually allow around
        5,000 KB per site.
      </p>
      <p>
        Last cleanup:{' '}
        {lastCleanup
          ? `${new Date(lastCleanup.at).toLocaleString()}, removed ${lastCleanup.removed} old entries (about ${charsToKB(lastCleanup.freedChars)} KB freed)`
          : 'none recorded'}
      </p>
      <p>
        Last failed save:{' '}
        {lastWriteFailure
          ? `${new Date(lastWriteFailure.at).toLocaleString()} (${lastWriteFailure.key})`
          : 'none recorded'}
      </p>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '14px' }}>
        <thead>
          <tr>
            <th style={cell}>Group</th>
            <th style={cell}>Entries</th>
            <th style={cell}>KB</th>
          </tr>
        </thead>
        <tbody>
          {report.groups.map((g) => (
            <tr key={g.group}>
              <td style={cell}>{g.group}</td>
              <td style={cell}>{g.keys}</td>
              <td style={cell}>{g.kB}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ marginTop: '20px' }}>
        <a href={base}>Back to puzzles</a>
      </p>
    </div>
  )
}
