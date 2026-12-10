export type WxConfig = {
  authMode: 'wechat' | 'mock';
  appId: string;
  appSecret: string;
  jwtSecret: string;
  accessTtl: number;
  refreshTtl: number;
  port: number;
};

/** Loaded by wx-api only: administrator startup never requires WeChat secrets. */
export function getWxConfig(env: NodeJS.ProcessEnv = process.env): WxConfig {
  const authMode = env.WX_AUTH_MODE || 'wechat';
  if (authMode !== 'wechat' && authMode !== 'mock')
    throw new Error('WX_AUTH_MODE must be wechat or mock');
  if (
    authMode === 'mock' &&
    !['development', 'test'].includes(env.NODE_ENV || '')
  )
    throw new Error(
      'Mock authentication requires explicit development or test environment',
    );
  const jwtSecret = env.WX_JWT_SECRET || '';
  if (Buffer.byteLength(jwtSecret) < 32)
    throw new Error('WX_JWT_SECRET must contain at least 32 bytes');
  if (jwtSecret === env.JWT_SECRET)
    throw new Error(
      'WX_JWT_SECRET must differ from the administrator signing secret',
    );
  if (authMode === 'wechat' && (!env.WX_APP_ID || !env.WX_APP_SECRET))
    throw new Error('WX_APP_ID and WX_APP_SECRET are required');
  const positive = (key: string, fallback: number, max: number) => {
    const value = Number(env[key] || fallback);
    if (!Number.isSafeInteger(value) || value < 1 || value > max)
      throw new Error(`${key} must be a positive integer <= ${max}`);
    return value;
  };
  return {
    authMode,
    appId: env.WX_APP_ID || 'nva-mock-app',
    appSecret: env.WX_APP_SECRET || '',
    jwtSecret,
    accessTtl: positive('WX_ACCESS_EXPIRES_IN', 1800, 86400),
    refreshTtl: positive('WX_REFRESH_EXPIRES_IN', 604800, 2592000),
    port: positive(env.WX_API_PORT ? 'WX_API_PORT' : 'WX_PORT', 3334, 65535),
  };
}
