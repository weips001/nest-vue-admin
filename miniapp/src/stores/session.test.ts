import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { useSessionStore } from './session'
beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('uni', {
    getStorageSync: vi.fn(() => ''),
    setStorageSync: vi.fn(),
    removeStorageSync: vi.fn(),
  })
})
it('restores a valid private session and removes malformed storage', () => {
  const session = useSessionStore()
  vi.mocked(uni.getStorageSync).mockReturnValue({
    accessToken: 'a',
    refreshToken: 'r',
    user: { id: 'u', nickName: '用户', status: 'NORMAL' },
  })
  session.restore()
  expect(session.user?.id).toBe('u')
  session.clear()
  expect(session.user).toBeNull()
  expect(uni.removeStorageSync).toHaveBeenCalled()
  vi.mocked(uni.getStorageSync).mockReturnValue({ accessToken: 'bad' })
  session.restore()
  expect(session.accessToken).toBe('')
})
it('persists rotated tokens only for the current session epoch', () => {
  const session = useSessionStore()
  const old = session.epoch
  session.clear()
  expect(
    session.establish(
      {
        accessToken: 'a',
        refreshToken: 'r',
        user: { id: 'u', nickName: '用户', status: 'NORMAL' },
      },
      old,
    ),
  ).toBe(false)
  expect(uni.setStorageSync).not.toHaveBeenCalled()
})
