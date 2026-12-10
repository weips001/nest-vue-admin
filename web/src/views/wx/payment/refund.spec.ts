import { describe, expect, it, vi } from 'vitest'
import { createRefundAction, formatAmount } from './refund'

describe('full refund interaction', () => {
  it('retains idempotency key and original reason after uncertain network failure', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ refund: { status: 'PROCESSING' } })
    const action = createRefundAction(send, () => crypto.randomUUID())
    await expect(action.submit('order', '误付')).rejects.toThrow('offline')
    await action.submit('order', '误付')
    expect(send.mock.calls[0]).toEqual(['order', '误付', send.mock.calls[0]![2]])
    expect(send.mock.calls[1]).toEqual(['order', '误付', send.mock.calls[0]![2]])
    expect(action.result.value?.refund?.status).toBe('PROCESSING')
    expect(action.pending.value).toBe(false)
  })
  it('blocks duplicate submission while awaiting channel response', async () => {
    let finish!: (value: { refund: null }) => void
    const send = vi.fn(() => new Promise<{ refund: null }>((resolve) => { finish = resolve }))
    const action = createRefundAction(send, () => crypto.randomUUID())
    const first = action.submit('order', '误付')
    await expect(action.submit('order', '误付')).rejects.toThrow('退款请求处理中')
    finish({ refund: null })
    await first
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('formats cents without hiding small or fractional yuan amounts', () => {
    expect(formatAmount(1)).toBe('0.01')
    expect(formatAmount(12345)).toBe('123.45')
  })
})
