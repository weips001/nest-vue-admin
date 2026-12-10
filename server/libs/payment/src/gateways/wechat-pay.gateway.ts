import { PaymentConfig } from '@app/config/payment.config';
import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { createDecipheriv, randomBytes, sign, verify } from 'node:crypto';

export type WechatResource = Record<string, any>;
export class WechatPayGateway {
  constructor(private readonly config: PaymentConfig) {}
  private signature(message: string | Buffer) {
    return sign(
      'RSA-SHA256',
      typeof message === 'string' ? Buffer.from(message) : message,
      this.config.privateKey,
    ).toString('base64');
  }
  private verify(
    headers: Record<string, string | string[] | undefined>,
    body: Buffer,
  ) {
    const header = (name: string) => {
      const value = headers[name];
      if (typeof value !== 'string' || !value)
        throw new BadRequestException('Invalid WeChat signature headers');
      return value;
    };
    const timestamp = header('wechatpay-timestamp');
    const nonce = header('wechatpay-nonce');
    const serial = header('wechatpay-serial');
    if (
      !/^\d+$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
      serial !== this.config.verifyId
    )
      throw new BadRequestException('Invalid WeChat signature time or key ID');
    const message = Buffer.concat([
      Buffer.from(`${timestamp}\n${nonce}\n`),
      body,
      Buffer.from('\n'),
    ]);
    if (
      !verify(
        'RSA-SHA256',
        message,
        this.config.verifyKey,
        Buffer.from(header('wechatpay-signature'), 'base64'),
      )
    )
      throw new BadRequestException('Invalid WeChat signature');
  }
  notification(
    headers: Record<string, string | string[] | undefined>,
    body: Buffer,
  ): { id: string; eventType: string; resource: WechatResource } {
    this.verify(headers, body);
    try {
      const envelope = JSON.parse(body.toString('utf8'));
      const resource = envelope.resource;
      if (
        typeof envelope.id !== 'string' ||
        !envelope.id ||
        envelope.id.length > 128 ||
        typeof envelope.event_type !== 'string' ||
        envelope.event_type.length > 64 ||
        resource.algorithm !== 'AEAD_AES_256_GCM'
      )
        throw new Error('Invalid envelope');
      const encrypted = Buffer.from(resource.ciphertext, 'base64');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        Buffer.from(this.config.apiV3Key),
        Buffer.from(resource.nonce),
      );
      decipher.setAuthTag(encrypted.subarray(-16));
      decipher.setAAD(Buffer.from(resource.associated_data || ''));
      const decoded = Buffer.concat([
        decipher.update(encrypted.subarray(0, -16)),
        decipher.final(),
      ]);
      return {
        id: envelope.id,
        eventType: envelope.event_type,
        resource: JSON.parse(decoded.toString('utf8')),
      };
    } catch {
      throw new BadRequestException('Invalid WeChat encrypted notification');
    }
  }
  async request(
    method: 'GET' | 'POST',
    endpoint: string,
    payload?: unknown,
  ): Promise<WechatResource> {
    const body = payload === undefined ? '' : JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString('hex');
    const signature = this.signature(
      `${method}\n${endpoint}\n${timestamp}\n${nonce}\n${body}\n`,
    );
    const authorization = `WECHATPAY2-SHA256-RSA2048 mchid="${this.config.mchId}",nonce_str="${nonce}",timestamp="${timestamp}",serial_no="${this.config.certSerialNo}",signature="${signature}"`;
    let response: Response;
    try {
      response = await fetch(`https://api.mch.weixin.qq.com${endpoint}`, {
        method,
        headers: {
          Authorization: authorization,
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'Wechatpay-Serial': this.config.verifyId,
        },
        body: body || undefined,
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new BadGatewayException('微信支付请求未确认，请同步原订单状态');
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    // Signed successful responses are the only remote evidence accepted for state updates.
    if (response.ok && response.status !== 204)
      this.verify(Object.fromEntries(response.headers), bytes);
    if (!response.ok) {
      let code: string | undefined;
      try {
        code = JSON.parse(bytes.toString('utf8')).code;
      } catch {
        /* Untrusted remote error body. */
      }
      if (response.status === 404 && code === 'ORDER_NOT_EXIST')
        return { trade_state: 'NOTFOUND' };
      if (response.status === 404 && code === 'RESOURCE_NOT_EXISTS')
        return { status: 'NOTFOUND' };
      throw new BadGatewayException('微信支付未受理或结果不确定，请同步原订单');
    }
    return bytes.length ? JSON.parse(bytes.toString('utf8')) : {};
  }
  async createJsapiPayment(order: {
    outTradeNo: string;
    subject: string;
    amountCents: number;
    currency: string;
    payerOpenId: string;
    expiresAt: Date;
  }) {
    const result = await this.request('POST', '/v3/pay/transactions/jsapi', {
      appid: this.config.appId,
      mchid: this.config.mchId,
      description: order.subject,
      out_trade_no: order.outTradeNo,
      notify_url: this.config.notifyUrl,
      time_expire: order.expiresAt.toISOString(),
      amount: { total: order.amountCents, currency: order.currency },
      payer: { openid: order.payerOpenId },
    });
    if (typeof result.prepay_id !== 'string')
      throw new BadGatewayException('微信预支付响应无效');
    const timeStamp = String(Math.floor(Date.now() / 1000));
    const nonceStr = randomBytes(16).toString('hex');
    const packageValue = `prepay_id=${result.prepay_id}`;
    return {
      prepayId: result.prepay_id as string,
      payment: {
        timeStamp,
        nonceStr,
        package: packageValue,
        signType: 'RSA' as const,
        paySign: this.signature(
          `${this.config.appId}\n${timeStamp}\n${nonceStr}\n${packageValue}\n`,
        ),
      },
    };
  }
  queryOrder(outTradeNo: string) {
    return this.request(
      'GET',
      `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(this.config.mchId)}`,
    );
  }
  closeOrder(outTradeNo: string) {
    return this.request(
      'POST',
      `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}/close`,
      { mchid: this.config.mchId },
    );
  }
  refund(
    order: { outTradeNo: string; amountCents: number },
    refund: { outRefundNo: string; reason: string },
  ) {
    return this.request('POST', '/v3/refund/domestic/refunds', {
      out_trade_no: order.outTradeNo,
      out_refund_no: refund.outRefundNo,
      reason: refund.reason,
      notify_url: this.config.refundNotifyUrl,
      amount: {
        refund: order.amountCents,
        total: order.amountCents,
        currency: 'CNY',
      },
    });
  }
  queryRefund(outRefundNo: string) {
    return this.request(
      'GET',
      `/v3/refund/domestic/refunds/${encodeURIComponent(outRefundNo)}`,
    );
  }
}
