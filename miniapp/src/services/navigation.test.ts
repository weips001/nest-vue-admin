import { expect, it } from 'vitest'
import {
  safeRedirect,
  navigationKind,
  mockEnabled,
  redirectExpiredSession,
} from './navigation'
import { vi } from 'vitest'
it('replaces protected page with login and a safe return path on expiry', () => {
  const redirectTo = vi.fn()
  vi.stubGlobal('uni', { redirectTo })
  vi.stubGlobal('getCurrentPages', () => [
    { route: 'pages/payment/detail', options: { id: 'order-1' } },
  ])
  redirectExpiredSession()
  expect(redirectTo).toHaveBeenCalledWith({
    url: '/pages/auth/login?redirect=%2Fpages%2Fpayment%2Fdetail%3Fid%3Dorder-1',
  })
  redirectTo.mockClear()
  vi.stubGlobal('getCurrentPages', () => [{ route: 'pages/home/index' }])
  redirectExpiredSession()
  expect(redirectTo).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})
it('allows only template routes and a valid detail identifier', () => {
  expect(safeRedirect(encodeURIComponent('/pages/payment/detail?id=order-1'))).toBe('/pages/payment/detail?id=order-1')
  expect(safeRedirect('%E0%A4%A')).toBe('/pages/my/index')
  expect(safeRedirect('%252Fpages%252Fmy%252Fprofile')).toBe('/pages/my/index')
  expect(safeRedirect('/pages/my/profile')).toBe('/pages/my/profile')
  expect(safeRedirect('/pages/payment/detail?id=abc-123')).toBe(
    '/pages/payment/detail?id=abc-123',
  )
  for (const url of [
    'https://evil.test',
    '/pages/auth/login',
    '/pages/goods/list',
    '//evil',
    '/pages/payment/detail?id=1&redirect=evil',
    '/pages/payment/detail',
  ])
    expect(safeRedirect(url)).toBe('/pages/my/index')
  expect(navigationKind('/pages/my/index')).toBe('switchTab')
  expect(navigationKind('/pages/my/profile')).toBe('redirectTo')
})
it('requires backend mock capability and an explicit development build', () => {
  expect(mockEnabled('mock', true, 'true')).toBe(true)
  expect(mockEnabled('wechat', true, 'true')).toBe(false)
  expect(mockEnabled('mock', false, 'true')).toBe(false)
  expect(mockEnabled('mock', true, undefined)).toBe(false)
})
