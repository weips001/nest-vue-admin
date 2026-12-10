export function safeRedirect(input: unknown): string {
  let value = typeof input === 'string' ? input : ''
  try { value = decodeURIComponent(value) } catch { return '/pages/my/index' }
  if (
    [
      '/pages/home/index',
      '/pages/my/index',
      '/pages/my/profile',
      '/pages/payment/index',
      '/pages/payment/orders',
    ].includes(value)
  )
    return value
  if (/^\/pages\/payment\/detail\?id=[a-zA-Z0-9_-]{1,100}$/.test(value))
    return value
  return '/pages/my/index'
}
export function navigationKind(path: string) {
  return ['/pages/home/index', '/pages/my/index'].includes(path)
    ? 'switchTab'
    : 'redirectTo'
}
export function finishLogin(path: string) {
  const url = safeRedirect(path)
  uni[navigationKind(url)]({ url })
}
export function requireLogin(path: string) {
  uni.navigateTo({
    url: `/pages/auth/login?redirect=${encodeURIComponent(safeRedirect(path))}`,
  })
}
export function redirectExpiredSession() {
  if (typeof getCurrentPages !== 'function') return
  const pages = getCurrentPages()
  const page = pages[pages.length - 1] as
    | { route?: string; options?: { id?: string } }
    | undefined
  if (
    !page?.route ||
    ['pages/home/index', 'pages/auth/login'].includes(page.route)
  )
    return
  const path = `/${page.route}${page.route === 'pages/payment/detail' && page.options?.id ? `?id=${page.options.id}` : ''}`
  uni.redirectTo({
    url: `/pages/auth/login?redirect=${encodeURIComponent(safeRedirect(path))}`,
  })
}
export function mockEnabled(
  mode: string,
  development: boolean,
  flag: string | undefined,
) {
  return mode === 'mock' && development && flag === 'true'
}
