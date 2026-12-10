import { useSessionStore } from '../stores/session'
import type { SessionData } from '../stores/session'
import { redirectExpiredSession } from './navigation'
export const baseUrl = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3334'
).replace(/\/$/, '')
export interface Envelope<T = unknown> {
  code: number
  data: T
  message?: string
}
export interface TransportResponse {
  statusCode: number
  data: Envelope<any>
}
interface RequestInput {
  url: string
  method: any
  data?: any
  header: Record<string, string>
  filePath?: string
}
type Send = (input: RequestInput) => Promise<TransportResponse>
export const uniTransport: Send = (input) =>
  new Promise((resolve, reject) => {
    if (input.filePath) {
      const { 'Content-Type': _, ...header } = input.header
      uni.uploadFile({
        url: input.url,
        filePath: input.filePath,
        name: 'file',
        header,
        success: (r) => {
          try {
            resolve({ statusCode: r.statusCode, data: JSON.parse(r.data) })
          } catch {
            reject(new Error('上传响应格式错误'))
          }
        },
        fail: () => reject(new Error('头像上传失败，请重试')),
      })
      return
    }
    uni.request({
      ...input,
      success: (r) => resolve(r as unknown as TransportResponse),
      fail: () => reject(new Error('网络请求失败，请稍后重试')),
    })
  })
export function createClient(
  session: ReturnType<typeof useSessionStore>,
  send: Send = uniTransport,
  onExpired: () => void = redirectExpiredSession,
) {
  let refreshing: Promise<void> | null = null
  function unwrap<T>(r: TransportResponse): T {
    if (r.statusCode < 200 || r.statusCode >= 300 || r.data?.code !== 200)
      throw new Error(r.data?.message || '请求失败')
    return r.data.data
  }
  async function request<T = unknown>(
    path: string,
    options: {
      method?: string
      data?: unknown
      headers?: Record<string, string>
      auth?: boolean
      filePath?: string
    } = {},
  ): Promise<T> {
    const authenticated =
        options.auth !== false && Boolean(session.accessToken),
      epoch = session.epoch,
      token = session.accessToken
    const run = (token: string) =>
      send({
        url: baseUrl + path,
        method: options.method || 'GET',
        data: options.data,
        filePath: options.filePath,
        header: {
          'Content-Type': 'application/json',
          ...options.headers,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      })
    let response = await run(options.auth === false ? '' : token)
    const current = () => {
      if (authenticated && session.epoch !== epoch)
        throw new Error('登录状态已改变')
    }
    current()
    if (response.statusCode === 401 || response.data?.code === 401) {
      if (!authenticated || !session.refreshToken) throw new Error('请先登录')
      if (token === session.accessToken) {
        if (!refreshing) {
          const refreshToken = session.refreshToken
          refreshing = (async () => {
            try {
              const r = await send({
                url: baseUrl + '/wx/auth/refresh',
                method: 'POST',
                data: { refreshToken },
                header: { 'Content-Type': 'application/json' },
              })
              current()
              const data = unwrap<SessionData>(r)
              if (!session.establish(data, epoch, true))
                throw new Error('登录状态已改变')
            } catch (error) {
              if (session.epoch === epoch) {
                session.clear()
                onExpired()
              }
              throw error
            }
          })().finally(() => {
            refreshing = null
          })
        }
        await refreshing
      }
      current()
      response = await run(session.accessToken)
      current()
      if (response.statusCode === 401 || response.data?.code === 401) {
        if (session.epoch === epoch) {
          session.clear()
          onExpired()
        }
        throw new Error('登录已失效，请重新登录')
      }
    }
    return unwrap<T>(response)
  }
  return request
}
let client: ReturnType<typeof createClient> | undefined
export function request<T = unknown>(
  path: string,
  options?: Parameters<ReturnType<typeof createClient>>[1],
): Promise<T> {
  client ??= createClient(useSessionStore())
  return client<T>(path, options)
}
