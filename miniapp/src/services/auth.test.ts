import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../stores/session'
import { login, logout } from './auth'
vi.mock('./request', () => ({ request: vi.fn() }))
import { request } from './request'
beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('uni', {
    setStorageSync: vi.fn(),
    removeStorageSync: vi.fn(),
    login: vi.fn(({ success }) => success({ code: 'wx-code' })),
  })
  vi.mocked(request).mockReset()
})
it('exchanges only a user initiated WeChat code and stores both tokens', async () => {
  vi.mocked(request).mockResolvedValue({
    accessToken: 'a',
    refreshToken: 'r',
    user: { id: 'u', nickName: '用户', status: 'NORMAL' },
  })
  await login(false)
  expect(request).toHaveBeenCalledWith('/wx/auth/login', {
    method: 'POST',
    data: { code: 'wx-code' },
    auth: false,
  })
  expect(useSessionStore().refreshToken).toBe('r')
})
it('clears local identity immediately even if server logout fails', async () => {
  const session = useSessionStore()
  session.establish({
    accessToken: 'a',
    refreshToken: 'r',
    user: { id: 'u', nickName: '用户', status: 'NORMAL' },
  })
  vi.mocked(request).mockRejectedValue(new Error('offline'))
  const pending = logout()
  expect(session.accessToken).toBe('')
  await expect(pending).rejects.toThrow('offline')
})
it('successful re-login advances the session epoch even for the same account', async () => {
  const session = useSessionStore()
  session.establish({
    accessToken: 'old',
    refreshToken: 'old-r',
    user: { id: 'u', nickName: '用户', status: 'NORMAL' },
  })
  const epoch = session.epoch
  vi.mocked(request).mockResolvedValue({
    accessToken: 'new',
    refreshToken: 'new-r',
    user: { id: 'u', nickName: '用户', status: 'NORMAL' },
  })
  await login(false)
  expect(session.epoch).toBeGreaterThan(epoch)
  expect(
    session.establish(
      {
        accessToken: 'stale',
        refreshToken: 'stale-r',
        user: { id: 'u', nickName: '用户', status: 'NORMAL' },
      },
      epoch,
    ),
  ).toBe(false)
  expect(session.accessToken).toBe('new')
})
