import { useSessionStore } from '../stores/session'
import type { SessionData } from '../stores/session'
import { request } from './request'
import { mockEnabled } from './navigation'
export interface HomeCapabilities {
  title: string
  description: string
  authMode: string
  paymentMode: string
}
export const getHome = () =>
  request<HomeCapabilities>('/wx/home', { auth: false })
export async function login(mock: boolean) {
  const session = useSessionStore(),
    epoch = session.epoch
  let data: SessionData
  if (mock) {
    const capabilities = await getHome()
    if (
      !mockEnabled(
        capabilities.authMode,
        import.meta.env.DEV,
        import.meta.env.VITE_ENABLE_MOCK,
      )
    )
      throw new Error('演示登录未启用')
    data = await request<SessionData>('/wx/auth/mock-login', {
      method: 'POST',
      auth: false,
    })
  } else {
    const code = await new Promise<string>((resolve, reject) =>
      uni.login({
        provider: 'weixin',
        success: (r) =>
          r.code ? resolve(r.code) : reject(new Error('未获取到微信登录凭据')),
        fail: () => reject(new Error('微信登录失败，请重试')),
      }),
    )
    data = await request<SessionData>('/wx/auth/login', {
      method: 'POST',
      data: { code },
      auth: false,
    })
  }
  if (!session.establish(data, epoch))
    throw new Error('登录状态已改变，请重新登录')
}
export async function logout() {
  const session = useSessionStore(),
    token = session.accessToken,
    refreshToken = session.refreshToken
  session.clear()
  if (token)
    await request('/wx/auth/logout', {
      method: 'POST',
      auth: false,
      headers: { Authorization: `Bearer ${token}` },
      data: { refreshToken },
    })
}
export function showError(error: unknown) {
  uni.showToast({
    title: error instanceof Error ? error.message : '操作失败，请稍后重试',
    icon: 'none',
  })
}
