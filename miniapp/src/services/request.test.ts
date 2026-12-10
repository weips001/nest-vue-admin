import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../stores/session'
import { createClient } from './request'
const sessionData = (suffix = '1') => ({
  accessToken: `access${suffix}`,
  refreshToken: `refresh${suffix}`,
  user: { id: 'u1', nickName: '用户', status: 'NORMAL' },
})
const response = (data: unknown, code = 200, statusCode = 200) => ({
  statusCode,
  data: { code, data, message: 'error' },
})
describe('authenticated requests', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.stubGlobal('uni', {
      getStorageSync: () => '',
      setStorageSync: vi.fn(),
      removeStorageSync: vi.fn(),
    })
  })
  it('unwraps business envelopes and handles business errors', async () => {
    const session = useSessionStore()
    const send = vi
      .fn()
      .mockResolvedValueOnce(response({ title: 'welcome' }))
      .mockResolvedValueOnce(response(null, 400))
    const request = createClient(session, send)
    await expect(request('/wx/home')).resolves.toEqual({ title: 'welcome' })
    await expect(request('/wx/home')).rejects.toThrow('error')
  })
  it('preserves a successful re-login while an old refresh is pending', async () => {
    const session = useSessionStore()
    session.establish(sessionData())
    let resolve!: (v: any) => void
    const send = vi.fn(async (input: any) =>
      input.url.endsWith('/refresh')
        ? new Promise<any>((r) => (resolve = r))
        : response(null, 401),
    )
    const pending = createClient(session, send)('/wx/users/me')
    await vi.waitFor(() => expect(resolve).toBeTypeOf('function'))
    session.establish(sessionData('new'))
    resolve(response(sessionData('old')))
    await expect(pending).rejects.toThrow('登录状态已改变')
    expect(session.accessToken).toBe('accessnew')
  })
  it('redirects only once when a shared refresh fails', async () => {
    const session = useSessionStore()
    session.establish(sessionData())
    const expired = vi.fn()
    const send = vi.fn(async () => response(null, 401))
    const request = createClient(session, send, expired)
    await Promise.allSettled([request('/wx/users/me'), request('/wx/payments')])
    expect(expired).toHaveBeenCalledTimes(1)
    expect(session.accessToken).toBe('')
  })
  it('retries avatar upload with the same file after token refresh', async () => {
    const session = useSessionStore()
    session.establish(sessionData())
    const send = vi.fn(async (input: any) =>
      input.url.endsWith('/refresh')
        ? response(sessionData('2'))
        : input.header.Authorization === 'Bearer access2'
          ? response({ fileId: 'f1', url: 'https://assets.example/avatar.png' })
          : response(null, 401),
    )
    await expect(
      createClient(session, send)('/wx/files/avatar', {
        method: 'POST',
        filePath: '/local/avatar.jpg',
      }),
    ).resolves.toMatchObject({ fileId: 'f1' })
    const uploads = send.mock.calls.filter(([input]) => input.filePath)
    expect(uploads).toHaveLength(2)
    expect(
      uploads.every(([input]) => input.filePath === '/local/avatar.jpg'),
    ).toBe(true)
  })
  it('shares a single refresh across concurrent HTTP and business 401s and retries once', async () => {
    const session = useSessionStore()
    session.establish(sessionData())
    const send = vi.fn(async (input: any) => {
      if (input.url.endsWith('/refresh')) {
        await Promise.resolve()
        return response(sessionData('2'))
      }
      return input.header.Authorization === 'Bearer access2'
        ? response('ok')
        : response(
            null,
            input.url.endsWith('/a') ? 200 : 401,
            input.url.endsWith('/a') ? 401 : 200,
          )
    })
    const request = createClient(session, send)
    await expect(
      Promise.all([request('/wx/a'), request('/wx/b')]),
    ).resolves.toEqual(['ok', 'ok'])
    expect(
      send.mock.calls.filter(([r]) => r.url.endsWith('/refresh')),
    ).toHaveLength(1)
    expect(session.accessToken).toBe('access2')
  })
  it('does not retry indefinitely and clears invalid credentials', async () => {
    const session = useSessionStore()
    session.establish(sessionData())
    const send = vi.fn(async (r: any) =>
      r.url.endsWith('/refresh')
        ? response(sessionData('2'))
        : response(null, 401),
    )
    await expect(createClient(session, send)('/wx/users/me')).rejects.toThrow()
    expect(send).toHaveBeenCalledTimes(3)
    expect(session.accessToken).toBe('')
  })
  it('does not restore a logged out session from a late refresh or login', async () => {
    const session = useSessionStore()
    session.establish(sessionData())
    const epoch = session.epoch
    let resolve!: (v: any) => void
    const send = vi.fn(async (r: any) =>
      r.url.endsWith('/refresh')
        ? new Promise<any>((r) => (resolve = r))
        : response(null, 401),
    )
    const pending = createClient(session, send)('/wx/users/me')
    await vi.waitFor(() => expect(resolve).toBeTypeOf('function'))
    session.clear()
    resolve(response(sessionData('2')))
    await expect(pending).rejects.toThrow()
    expect(session.accessToken).toBe('')
    expect(session.establish(sessionData(), epoch)).toBe(false)
  })
  it('rejects stale authenticated responses after account change', async () => {
    const session = useSessionStore()
    session.establish(sessionData())
    let resolve!: (v: any) => void
    const pending = createClient(
      session,
      () => new Promise((r) => (resolve = r)),
    )('/wx/users/me')
    session.clear()
    session.establish({
      ...sessionData('2'),
      user: { id: 'u2', nickName: '另一个用户', status: 'NORMAL' },
    })
    resolve(response({ id: 'u1' }))
    await expect(pending).rejects.toThrow('登录状态已改变')
  })
})
