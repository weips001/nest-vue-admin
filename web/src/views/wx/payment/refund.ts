import { ref, shallowRef } from 'vue'

export const formatAmount = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`

export function createRefundAction<T extends { refund: { status: string } | null }>(send: (id: string, reason: string, key: string) => Promise<T>, newKey = () => crypto.randomUUID()) {
  const pending = ref(false)
  const result = shallowRef<T>()
  const retries = new Map<string, { reason: string; key: string }>()
  async function submit(id: string, reason: string) {
    if (pending.value) throw new Error('退款请求处理中')
    const previous = retries.get(id)
    if (previous && previous.reason !== reason) throw new Error('上次退款结果尚未确认，请使用原原因重试或核对状态')
    const attempt = previous ?? { reason, key: newKey() }
    retries.set(id, attempt)
    pending.value = true
    try {
      result.value = await send(id, attempt.reason, attempt.key)
      return result.value
    } finally { pending.value = false }
  }
  return { pending, result, submit, retryReason: (id: string) => retries.get(id)?.reason }
}
