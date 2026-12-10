import { createCipheriv, generateKeyPairSync, sign } from 'node:crypto';
import { WechatPayGateway } from './wechat-pay.gateway';

const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const privateKey = keys.privateKey
  .export({ type: 'pkcs8', format: 'pem' })
  .toString();
const publicKey = keys.publicKey
  .export({ type: 'spki', format: 'pem' })
  .toString();
const config: any = {
  mode: 'wechat',
  appId: 'app',
  mchId: 'merchant',
  privateKey,
  verifyKey: publicKey,
  verifyId: 'PUB_KEY_ID_TEST',
  apiV3Key: '12345678901234567890123456789012',
  certSerialNo: 'cert',
};
function fixture(
  type = 'TRANSACTION.SUCCESS',
  resource = { out_trade_no: 'order', amount: { total: 1 } },
) {
  const cipher = createCipheriv(
    'aes-256-gcm',
    Buffer.from(config.apiV3Key),
    Buffer.from('123456789012'),
  );
  cipher.setAAD(Buffer.from('transaction'));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(resource), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString('base64');
  const body = Buffer.from(
    JSON.stringify({
      id: 'event',
      event_type: type,
      resource: {
        algorithm: 'AEAD_AES_256_GCM',
        associated_data: 'transaction',
        nonce: '123456789012',
        ciphertext,
      },
    }),
  );
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = 'nonce';
  const signature = sign(
    'RSA-SHA256',
    Buffer.concat([
      Buffer.from(`${timestamp}\n${nonce}\n`),
      body,
      Buffer.from('\n'),
    ]),
    privateKey,
  ).toString('base64');
  return {
    body,
    headers: {
      'wechatpay-timestamp': timestamp,
      'wechatpay-nonce': nonce,
      'wechatpay-signature': signature,
      'wechatpay-serial': config.verifyId,
    },
  };
}
describe('WeChat API v3 notification crypto', () => {
  const gateway = new WechatPayGateway(config);
  it('verifies exact bytes and decrypts authenticated payment evidence', () => {
    const f = fixture();
    expect(gateway.notification(f.headers, f.body).resource.out_trade_no).toBe(
      'order',
    );
    expect(() =>
      gateway.notification(
        f.headers,
        Buffer.concat([f.body, Buffer.from(' ')]),
      ),
    ).toThrow();
  });
  it('rejects unknown signing key IDs and stale notifications', () => {
    const f = fixture();
    expect(() =>
      gateway.notification(
        { ...f.headers, 'wechatpay-serial': 'unknown' },
        f.body,
      ),
    ).toThrow();
    expect(() =>
      gateway.notification(
        { ...f.headers, 'wechatpay-timestamp': '1' },
        f.body,
      ),
    ).toThrow();
  });
  it('rejects decryption with an incorrect API key', () => {
    const f = fixture();
    expect(() =>
      new WechatPayGateway({
        ...config,
        apiV3Key: 'x'.repeat(32),
      }).notification(f.headers, f.body),
    ).toThrow();
  });
  it('decrypts refund protocol without assuming payment appid or payer fields', () => {
    const f = fixture('REFUND.SUCCESS', {
      out_refund_no: 'refund',
      amount: { total: 1, refund: 1 },
    } as any);
    expect(gateway.notification(f.headers, f.body).resource.out_refund_no).toBe(
      'refund',
    );
  });
});
