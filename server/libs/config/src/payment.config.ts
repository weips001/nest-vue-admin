import {
  X509Certificate,
  createPrivateKey,
  createPublicKey,
} from 'node:crypto';
import { readFileSync } from 'node:fs';

export type PaymentConfig = {
  mode: 'disabled' | 'mock' | 'wechat';
  amountCents: number;
  subject: string;
  appId: string;
  mchId: string;
  certSerialNo: string;
  privateKey: string;
  apiV3Key: string;
  verifyKey: string;
  verifyId: string;
  notifyUrl: string;
  refundNotifyUrl: string;
};
export function getPaymentConfig(
  env: NodeJS.ProcessEnv = process.env,
): PaymentConfig {
  const mode = env.WX_PAY_MODE || 'disabled';
  if (!['disabled', 'mock', 'wechat'].includes(mode))
    throw new Error('WX_PAY_MODE must be disabled, mock or wechat');
  if (mode === 'mock' && !['development', 'test'].includes(env.NODE_ENV || ''))
    throw new Error('Mock payment requires development or test');
  const amountCents = Number(env.PAY_DEMO_AMOUNT_CENTS || 1);
  if (
    !Number.isSafeInteger(amountCents) ||
    amountCents < 1 ||
    amountCents > 2147483647
  )
    throw new Error(
      'PAY_DEMO_AMOUNT_CENTS must be a positive integer within Int range',
    );
  const cfg: PaymentConfig = {
    mode: mode as PaymentConfig['mode'],
    amountCents,
    subject: '模板支付体验',
    appId: env.WX_APP_ID || 'nva-mock-app',
    mchId: env.WX_PAY_MCH_ID || 'mock',
    certSerialNo: env.WX_PAY_CERT_SERIAL_NO || '',
    privateKey: '',
    apiV3Key: env.WX_PAY_API_V3_KEY || '',
    verifyKey: '',
    verifyId: '',
    notifyUrl: env.WX_PAY_NOTIFY_URL || '',
    refundNotifyUrl: env.WX_REFUND_NOTIFY_URL || '',
  };
  if (mode !== 'wechat') return cfg;
  for (const key of [
    'WX_APP_ID',
    'WX_PAY_MCH_ID',
    'WX_PAY_CERT_SERIAL_NO',
    'WX_PAY_PRIVATE_KEY_PATH',
    'WX_PAY_API_V3_KEY',
    'WX_PAY_VERIFY_MODE',
    'WX_PAY_NOTIFY_URL',
    'WX_REFUND_NOTIFY_URL',
  ])
    if (!env[key]) throw new Error(`Missing payment setting: ${key}`);
  if (Buffer.byteLength(cfg.apiV3Key) !== 32)
    throw new Error('WX_PAY_API_V3_KEY must be 32 bytes');
  for (const url of [cfg.notifyUrl, cfg.refundNotifyUrl])
    if (new URL(url).protocol !== 'https:')
      throw new Error('WeChat notification URLs require HTTPS');
  cfg.privateKey = readFileSync(env.WX_PAY_PRIVATE_KEY_PATH!, 'utf8');
  createPrivateKey(cfg.privateKey);
  if (env.WX_PAY_VERIFY_MODE === 'public-key') {
    if (!env.WX_PAY_PUBLIC_KEY_PATH || !env.WX_PAY_PUBLIC_KEY_ID)
      throw new Error('Payment public key path and ID are required');
    cfg.verifyKey = readFileSync(env.WX_PAY_PUBLIC_KEY_PATH, 'utf8');
    cfg.verifyId = env.WX_PAY_PUBLIC_KEY_ID;
    createPublicKey(cfg.verifyKey);
  } else if (env.WX_PAY_VERIFY_MODE === 'certificate') {
    if (!env.WX_PAY_PLATFORM_CERT_PATH)
      throw new Error('Payment platform certificate is required');
    const certificate = new X509Certificate(
      readFileSync(env.WX_PAY_PLATFORM_CERT_PATH, 'utf8'),
    );
    if (
      Date.parse(certificate.validTo) <= Date.now() ||
      Date.parse(certificate.validFrom) > Date.now()
    )
      throw new Error('Payment platform certificate is not currently valid');
    cfg.verifyKey = certificate.publicKey
      .export({ type: 'spki', format: 'pem' })
      .toString();
    cfg.verifyId = certificate.serialNumber.toUpperCase();
  } else
    throw new Error('WX_PAY_VERIFY_MODE must be public-key or certificate');
  return cfg;
}
