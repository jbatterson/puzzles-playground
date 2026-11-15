import { beforeEach, describe, expect, it } from 'vitest'
import { summarizeLocalStorage } from '../storageReport.js'

describe('summarizeLocalStorage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('groups entries by game, with resume boards and hub slots split out', () => {
    localStorage.setItem('tumblebug:2026-11-15:0', '2')
    localStorage.setItem('tumblebug:2026-11-15:0:moves', '7')
    localStorage.setItem('tumblebug:2026-11-15:1:gameState', 'x'.repeat(2000))
    localStorage.setItem('hubDailySlot:rolypoly:2026-11-15', '1')

    const report = summarizeLocalStorage()

    expect(report.keys).toBe(4)
    expect(report.groups[0].group).toBe('tumblebug (resume boards)')
    const names = report.groups.map((g) => g.group)
    expect(names).toContain('tumblebug')
    expect(names).toContain('hubDailySlot:rolypoly')
    expect(report.groups.find((g) => g.group === 'tumblebug').keys).toBe(2)
    expect(report.lastCleanup).toBeNull()
    expect(report.lastWriteFailure).toBeNull()
  })
})
