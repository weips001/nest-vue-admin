import { afterEach, expect, it, vi } from 'vitest'
import {
  createOrderKey,
  createPaymentPoller,
  paymentLabel,
  isPaymentInFlight,
  canRetryPayment,
} from './payment'
it('allows canonical PAYING orders to resume polling and retry the same order', () => {
  expect(isPaymentInFlight('PAYING')).toBe(true)
  expect(canRetryPayment('PAYING')).toBe(true)
  expect(paymentLabel({ status: 'PAYING' })).toBe('支付结果待确认')
  expect(canRetryPayment('PAID')).toBe(false)
})
afterEach(() => vi.useRealTimers())
it('waits for backend PAID and stops after at most ten syncs', async () => {
  vi.useFakeTimers()
  const sync = vi.fn().mockResolvedValue({ status: 'PENDING' })
  const update = vi.fn()
  const poll = createPaymentPoller(sync, update)
  poll.start()
  await vi.advanceTimersByTimeAsync(22000)
  expect(sync).toHaveBeenCalledTimes(10)
  expect(update).toHaveBeenCalledTimes(10)
})
it('cancels timers and ignores an in flight sync when hidden', async () => {
  vi.useFakeTimers()
  let resolve!: (x: any) => void
  const update = vi.fn()
  const poll = createPaymentPoller(
    () => new Promise((r) => (resolve = r)),
    update,
  )
  poll.start()
  await vi.advanceTimersByTimeAsync(2000)
  poll.stop()
  resolve({ status: 'PAID' })
  await Promise.resolve()
  expect(update).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(20000)
  expect(update).not.toHaveBeenCalled()
})
it('stops after verified payment and reports refunds distinctly', async () => {
  vi.useFakeTimers()
  const sync = vi.fn().mockResolvedValue({ status: 'PAID' })
  const poll = createPaymentPoller(sync, vi.fn())
  poll.start()
  await vi.advanceTimersByTimeAsync(20000)
  expect(sync).toHaveBeenCalledTimes(1)
  expect(
    paymentLabel({ status: 'PAID', refund: { status: 'PROCESSING' } }),
  ).toContain('退款处理中')
  expect(
    paymentLabel({ status: 'PAID', refund: { status: 'SUCCESS' } }),
  ).toContain('已退款')
  expect(createOrderKey()).not.toBe(createOrderKey())
})
