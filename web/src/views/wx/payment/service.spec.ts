import { beforeEach, describe, expect, it, vi } from 'vitest'
const request = vi.hoisted(() => vi.fn())
vi.mock('@/utils/request.ts', () => ({ default: request }))
import { refundPayment, listPayments } from './service'
describe('admin payment requests', () => {
  beforeEach(() => request.mockReset())
  it('sends only refund reason and a stable key, never a client amount', async () => {
    await refundPayment('order', '误付', 'key')
    expect(request).toHaveBeenCalledWith('/wx-payment/order/refund', { method: 'POST', data: { reason: '误付' }, headers: { 'Idempotency-Key': 'key' } })
  })
  it('forwards filters and pagination through the admin payment endpoint', async () => {
    const query = { current: 2, pageSize: 10, wxUserId: 'member', refundStatus: 'PROCESSING' }
    await listPayments(query)
    expect(request).toHaveBeenCalledWith('/wx-payment', { method: 'GET', params: query })
  })
})
