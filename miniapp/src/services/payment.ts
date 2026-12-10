export interface PaymentOrder {
  id: string
  outTradeNo: string
  subject: string
  amountCents: number
  currency: string
  status: string
  provider: 'wechat' | 'mock' | 'disabled'
  createdAt?: string
  refund?: { status: string; amountCents?: number }
}
export interface Product {
  productCode: 'template-demo'
  subject: string
  amountCents: number
  currency: 'CNY'
  enabled: boolean
  provider: 'wechat' | 'mock' | 'disabled'
}
let keySequence = 0
export function createOrderKey() {
  return `miniapp-${Date.now()}-${++keySequence}-${Math.random().toString(36).slice(2, 12)}`
}
export function isPaymentInFlight(status: string) {
  return ['PAYING', 'PENDING', 'NOTPAY'].includes(status)
}
export function canRetryPayment(status: string) {
  return status === 'CREATED' || isPaymentInFlight(status)
}
export function paymentLabel(order: {
  status: string
  refund?: { status: string }
}) {
  if (order.refund?.status === 'SUCCESS') return '已退款'
  if (['PROCESSING', 'PENDING'].includes(order.refund?.status))
    return '退款处理中'
  if (order.refund?.status === 'FAILED' || order.refund?.status === 'ABNORMAL')
    return '退款异常，请联系客服'
  return (
    (
      {
        PAID: '支付成功',
        PENDING: '支付结果待确认',
        PAYING: '支付结果待确认',
        CREATED: '待支付',
        NOTPAY: '待支付',
        CLOSED: '已关闭',
        FAILED: '支付失败',
        REFUNDED: '已退款',
      } as Record<string, string>
    )[order.status] || order.status
  )
}
export function createPaymentPoller<T extends { status: string }>(
  sync: () => Promise<T>,
  update: (order: T) => void,
  onError: (error: unknown) => void = () => {},
) {
  let timer: ReturnType<typeof setTimeout> | undefined,
    generation = 0
  function stop() {
    generation++
    if (timer) clearTimeout(timer)
    timer = undefined
  }
  function start() {
    stop()
    const run = generation
    let count = 0
    const tick = async () => {
      try {
        const order = await sync()
        if (run !== generation) return
        update(order)
        count++
        if (
          !['PAID', 'CLOSED', 'FAILED', 'REFUNDED'].includes(order.status) &&
          count < 10
        )
          timer = setTimeout(tick, 2000)
      } catch (error) {
        if (run === generation) onError(error)
      }
    }
    timer = setTimeout(tick, 2000)
  }
  return { start, stop }
}
