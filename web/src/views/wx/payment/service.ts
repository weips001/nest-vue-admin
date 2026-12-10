import type { ListResult, Result } from '@/types/global'
import request from '@/utils/request.ts'

export interface PaymentRecord { id: string; outTradeNo: string; wxUserId: string; subject: string; amountCents: number; currency: string; status: string; provider: string; transactionId: string | null; createdAt: string; paidAt: string | null; expiresAt: string; refund: { id: string; status: string; amountCents: number; reason: string; refundedAt: string | null } | null }
export interface PaymentQuery { current: number; pageSize: number; wxUserId?: string; outTradeNo?: string; provider?: string; status?: string; refundStatus?: string }
export const listPayments = (params: PaymentQuery): Promise<ListResult<PaymentRecord>> => request('/wx-payment', { method: 'GET', params })
export const getPayment = (id: string): Promise<Result<PaymentRecord>> => request(`/wx-payment/${id}`, { method: 'GET' })
export const syncPayment = (id: string): Promise<Result<PaymentRecord>> => request(`/wx-payment/${id}/sync`, { method: 'POST' })
export const refundPayment = (id: string, reason: string, key: string): Promise<Result<PaymentRecord>> => request(`/wx-payment/${id}/refund`, { method: 'POST', data: { reason }, headers: { 'Idempotency-Key': key } })
