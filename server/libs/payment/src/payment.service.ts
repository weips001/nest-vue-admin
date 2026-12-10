import { ApiException } from '@app/common';
import type { PaymentConfig } from '@app/config/payment.config';
import { PrismaService } from '@app/database';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { PayOrder, PayRefund, Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import {
  WechatPayGateway,
  WechatResource,
} from './gateways/wechat-pay.gateway';
import { PaymentStateService } from './payment-state.service';

export const PAYMENT_CONFIG = Symbol('PAYMENT_CONFIG');
type Context = { id: string };
type OrderWithRefund = PayOrder & { refund: PayRefund | null };
const hash = (value: string | Buffer) =>
  createHash('sha256').update(value).digest('hex');
const number = (prefix: string) =>
  prefix + randomUUID().replaceAll('-', '').slice(0, 30);
const requestKey = (key: string) => {
  if (typeof key !== 'string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(key))
    throw new ApiException('请提供有效的 Idempotency-Key', 400);
  return key;
};
const uniqueConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError
    ? error.code === 'P2002'
    : (error as { code?: string })?.code === 'P2002';

@Injectable()
export class PaymentService {
  private readonly state = new PaymentStateService();
  private readonly logger = new Logger(PaymentService.name);
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_CONFIG) readonly config: PaymentConfig,
  ) {}
  product() {
    return {
      productCode: 'template-demo',
      subject: this.config.subject,
      amountCents: this.config.amountCents,
      currency: 'CNY',
      enabled: this.config.mode !== 'disabled',
      provider: this.config.mode,
    };
  }
  summary(order: OrderWithRefund) {
    return {
      id: order.id,
      outTradeNo: order.outTradeNo,
      wxUserId: order.wxUserId,
      subject: order.subject,
      amountCents: order.amountCents,
      currency: order.currency,
      status: order.status,
      provider: order.provider,
      transactionId: order.transactionId,
      createdAt: order.createdAt,
      paidAt: order.paidAt,
      expiresAt: order.expiresAt,
      refund: order.refund
        ? {
            id: order.refund.id,
            status: order.refund.status,
            amountCents: order.refund.amountCents,
            reason: order.refund.reason,
            refundedAt: order.refund.refundedAt,
          }
        : null,
    };
  }
  private gateway(order: PayOrder) {
    if (
      order.provider !== 'wechat' ||
      this.config.mode !== 'wechat' ||
      order.appId !== this.config.appId ||
      order.mchId !== this.config.mchId
    )
      throw new ApiException('当前支付配置无法处理此订单', 400);
    return new WechatPayGateway(this.config);
  }
  private mockAllowed(order: PayOrder) {
    if (
      this.config.mode !== 'mock' ||
      order.provider !== 'mock' ||
      !['development', 'test'].includes(process.env.NODE_ENV || '')
    )
      throw new ApiException('演示支付不可用', 404);
  }
  async owned(userId: string, id: string) {
    const order = await this.prisma.payOrder.findFirst({
      where: { id, wxUserId: userId },
      include: { refund: true },
    });
    if (!order) throw new ApiException('支付记录不存在', 404);
    return order;
  }
  async detail(id: string) {
    const order = await this.prisma.payOrder.findUnique({
      where: { id },
      include: { refund: true },
    });
    if (!order) throw new ApiException('支付记录不存在', 404);
    return this.summary(order);
  }
  async list(query: {
    skip?: number;
    take?: number;
    wxUserId?: string;
    outTradeNo?: string;
    status?: string;
    provider?: string;
    refundStatus?: string;
  }) {
    const where: Prisma.PayOrderWhereInput = {
      wxUserId: query.wxUserId,
      outTradeNo: query.outTradeNo ? { contains: query.outTradeNo } : undefined,
      status: query.status,
      provider: query.provider,
      refund: query.refundStatus
        ? { is: { status: query.refundStatus } }
        : undefined,
    };
    const [list, total] = await Promise.all([
      this.prisma.payOrder.findMany({
        where,
        skip: query.skip,
        take: query.take ?? 20,
        orderBy: { createdAt: 'desc' },
        include: { refund: true },
      }),
      this.prisma.payOrder.count({ where }),
    ]);
    return { list: list.map((order) => this.summary(order)), total };
  }
  async create(context: Context, productCode: string, key: string) {
    requestKey(key);
    if (productCode !== 'template-demo')
      throw new ApiException('商品不存在', 400);
    if (this.config.mode === 'disabled')
      throw new ApiException('支付功能未启用', 400);
    const user = await this.prisma.wxUser.findUnique({
      where: { id: context.id },
    });
    if (
      !user ||
      user.status !== '0' ||
      user.provider !== this.config.mode ||
      user.appId !== this.config.appId
    )
      throw new ApiException('当前用户无法使用此支付渠道', 403);
    const requestHash = hash(productCode);
    const existing = await this.prisma.payOrder.findUnique({
      where: { wxUserId_requestKey: { wxUserId: user.id, requestKey: key } },
      include: { refund: true },
    });
    if (existing) {
      if (existing.requestHash !== requestHash)
        throw new ApiException('幂等键已用于其他请求', 409);
      return this.summary(existing);
    }
    try {
      const order = await this.prisma.payOrder.create({
        data: {
          outTradeNo: number(this.config.mode === 'mock' ? 'm_' : 'w_'),
          wxUserId: user.id,
          provider: this.config.mode,
          appId: user.appId,
          mchId: this.config.mchId,
          payerOpenId: user.openId,
          subject: this.config.subject,
          amountCents: this.config.amountCents,
          currency: 'CNY',
          requestKey: key,
          requestHash,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          nextSyncAt: new Date(Date.now() + 60000),
        },
        include: { refund: true },
      });
      return this.summary(order);
    } catch (error) {
      if (!uniqueConflict(error)) throw error;
      const order = await this.prisma.payOrder.findUnique({
        where: { wxUserId_requestKey: { wxUserId: user.id, requestKey: key } },
        include: { refund: true },
      });
      if (!order || order.requestHash !== requestHash)
        throw new ApiException('订单创建冲突，请使用原请求重试', 409);
      return this.summary(order);
    }
  }
  async prepay(context: Context, id: string) {
    let order = await this.owned(context.id, id);
    if (order.status === 'PAID' || order.status === 'CLOSED')
      throw new ApiException('订单已付款或关闭', 409);
    if (order.expiresAt <= new Date()) {
      await this.sync(id);
      throw new ApiException('支付窗口已过期，请查看订单状态', 409);
    }
    if (order.provider === 'mock') {
      this.mockAllowed(order);
      return { provider: 'mock' };
    }
    const gateway = this.gateway(order);
    const owner = randomUUID();
    if (!(await this.claimOrder(id, owner)))
      throw new ApiException('订单正在核对，请稍后重试原订单', 409);
    try {
      // Query before every prepay retry, under the same claim as prepayment.
      await this.sync(id, owner);
      order = await this.owned(context.id, id);
      if (['PAID', 'CLOSED'].includes(order.status))
        throw new ApiException('订单状态已变化，请刷新', 409);
      const result = await gateway.createJsapiPayment(order);
      await this.prisma.payOrder.updateMany({
        where: { id, status: { in: ['CREATED', 'PAYING'] } },
        data: { status: 'PAYING', prepayId: result.prepayId },
      });
      return { provider: 'wechat', payment: result.payment };
    } finally {
      await this.releaseOrder(id, owner);
    }
  }
  private mockPayment(order: PayOrder): WechatResource {
    return {
      appid: order.appId,
      mchid: order.mchId,
      out_trade_no: order.outTradeNo,
      transaction_id: `mock_${order.outTradeNo}`,
      trade_state: 'SUCCESS',
      success_time: new Date().toISOString(),
      payer: { openid: order.payerOpenId },
      amount: { total: order.amountCents, currency: order.currency },
    };
  }
  private mockRefund(
    order: PayOrder,
    refund: PayRefund,
    status: string,
  ): WechatResource {
    return {
      mchid: order.mchId,
      out_trade_no: order.outTradeNo,
      transaction_id: order.transactionId,
      out_refund_no: refund.outRefundNo,
      refund_id: `mock_${refund.outRefundNo}`,
      status,
      success_time: new Date().toISOString(),
      amount: {
        total: order.amountCents,
        refund: refund.amountCents,
        currency: order.currency,
      },
    };
  }
  async mockResult(context: Context, id: string, result: string) {
    const order = await this.owned(context.id, id);
    this.mockAllowed(order);
    if (!['success', 'cancel', 'fail', 'pending'].includes(result))
      throw new ApiException('演示结果无效', 400);
    if (order.status === 'CLOSED') throw new ApiException('订单已关闭', 409);
    if (result === 'success') {
      if (order.status !== 'PAID' && order.expiresAt <= new Date())
        throw new ApiException('支付窗口已过期，请重新创建订单', 409);
      await this.prisma.$transaction((tx) =>
        this.state.payment(tx, order, this.mockPayment(order)),
      );
    }
    return this.detail(id);
  }
  private async claimOrder(id: string, owner: string) {
    const now = new Date();
    const claimed = await this.prisma.payOrder.updateMany({
      where: { id, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
      data: { leaseOwner: owner, leaseUntil: new Date(Date.now() + 90000) },
    });
    return claimed.count === 1;
  }
  private async releaseOrder(id: string, owner: string) {
    await this.prisma.payOrder.updateMany({
      where: { id, leaseOwner: owner },
      data: { leaseOwner: null, leaseUntil: new Date(Date.now() + 2000) },
    });
  }
  async sync(id: string, claimedOwner?: string) {
    if (claimedOwner) return this.syncRemote(id);
    const owner = randomUUID();
    if (!(await this.claimOrder(id, owner))) return this.detail(id);
    try {
      return await this.syncRemote(id);
    } finally {
      await this.releaseOrder(id, owner);
    }
  }
  private async syncRemote(id: string) {
    const order = await this.prisma.payOrder.findUnique({
      where: { id },
      include: { refund: true },
    });
    if (!order) throw new ApiException('支付记录不存在', 404);
    if (order.provider === 'mock') {
      this.mockAllowed(order);
      if (
        order.refund &&
        ['PENDING', 'PROCESSING'].includes(order.refund.status)
      )
        await this.prisma.$transaction((tx) =>
          this.state.refund(
            tx,
            order,
            order.refund!,
            this.mockRefund(order, order.refund!, 'SUCCESS'),
          ),
        );
      if (order.status !== 'PAID' && order.expiresAt <= new Date())
        await this.prisma.payOrder.updateMany({
          where: { id, status: { not: 'PAID' } },
          data: { status: 'CLOSED', closedAt: new Date() },
        });
      return this.detail(id);
    }
    const gateway = this.gateway(order);
    if (order.status !== 'PAID') {
      const evidence = await gateway.queryOrder(order.outTradeNo);
      if (evidence.trade_state !== 'NOTFOUND')
        await this.prisma.$transaction((tx) =>
          this.state.payment(tx, order, evidence),
        );
      if (
        ['NOTFOUND', 'NOTPAY', 'USERPAYING'].includes(evidence.trade_state) &&
        order.expiresAt <= new Date()
      ) {
        if (evidence.trade_state !== 'NOTFOUND')
          await gateway.closeOrder(order.outTradeNo);
        const checked = await gateway.queryOrder(order.outTradeNo);
        if (checked.trade_state === 'NOTFOUND')
          await this.prisma.payOrder.updateMany({
            where: { id, status: { not: 'PAID' } },
            data: { status: 'CLOSED', closedAt: new Date() },
          });
        else
          await this.prisma.$transaction((tx) =>
            this.state.payment(tx, order, checked),
          );
      }
    }
    if (order.refund && order.refund.status !== 'SUCCESS') {
      const refunded = await gateway.queryRefund(order.refund.outRefundNo);
      if (refunded.status !== 'NOTFOUND')
        await this.prisma.$transaction((tx) =>
          this.state.refund(tx, order, order.refund!, refunded),
        );
      else if (['PENDING', 'FAILED'].includes(order.refund.status))
        await this.sendRefund(order, order.refund);
    }
    return this.detail(id);
  }
  async refund(id: string, adminId: string, reason: string, key: string) {
    requestKey(key);
    reason = reason.trim();
    if (!reason || reason.length > 80)
      throw new ApiException('退款原因须为1至80字', 400);
    const order = await this.prisma.payOrder.findUnique({
      where: { id },
      include: { refund: true },
    });
    if (!order) throw new ApiException('支付记录不存在', 404);
    if (order.status !== 'PAID')
      throw new ApiException('仅已确认付款订单可退款', 409);
    if (order.provider === 'mock') this.mockAllowed(order);
    else this.gateway(order);
    let refund = order.refund;
    if (!refund) {
      try {
        refund = await this.prisma.payRefund.create({
          data: {
            payOrderId: id,
            outRefundNo: number(order.provider === 'mock' ? 'mr' : 'wr'),
            amountCents: order.amountCents,
            reason,
            requestedById: adminId,
            requestKey: key,
            requestHash: hash(`${id}:${reason}`),
            nextSyncAt: new Date(Date.now() + 60000),
          },
        });
      } catch (error) {
        if (!uniqueConflict(error)) throw error;
        refund = await this.prisma.payRefund.findUnique({
          where: { payOrderId: id },
        });
        if (!refund) throw error;
      }
    }
    if (
      refund.requestKey === key &&
      refund.requestHash !== hash(`${id}:${reason}`)
    )
      throw new ApiException('退款幂等请求内容冲突', 409);
    if (
      refund.status === 'SUCCESS' ||
      ['PROCESSING', 'CLOSED', 'ABNORMAL'].includes(refund.status)
    )
      return this.detail(id);
    // Before any retry, query this fixed refund number. Never replace an uncertain refund.
    if (
      refund.createdAt &&
      Date.now() - refund.createdAt.getTime() > 1000 &&
      order.provider === 'wechat'
    ) {
      const known = await this.gateway(order).queryRefund(refund.outRefundNo);
      if (known.status !== 'NOTFOUND') {
        await this.prisma.$transaction((tx) =>
          this.state.refund(tx, order, refund, known),
        );
        return this.detail(id);
      }
    }
    await this.sendRefund(order, refund);
    return this.detail(id);
  }
  private async sendRefund(order: PayOrder, refund: PayRefund) {
    const evidence =
      order.provider === 'mock'
        ? (this.mockAllowed(order),
          this.mockRefund(order, refund, 'PROCESSING'))
        : await this.gateway(order).refund(order, refund);
    await this.prisma.$transaction((tx) =>
      this.state.refund(tx, order, refund, evidence),
    );
  }
  async notify(
    headers: Record<string, string | string[] | undefined>,
    body: Buffer,
    kind: 'payment' | 'refund',
  ) {
    if (this.config.mode !== 'wechat')
      throw new ApiException('微信回调未启用', 404);
    const event = new WechatPayGateway(this.config).notification(headers, body);
    if (
      (kind === 'payment' && event.eventType !== 'TRANSACTION.SUCCESS') ||
      (kind === 'refund' &&
        !['REFUND.SUCCESS', 'REFUND.ABNORMAL', 'REFUND.CLOSED'].includes(
          event.eventType,
        ))
    )
      throw new ApiException('通知类型不匹配', 400);
    const digest = hash(body);
    const duplicate = await this.prisma.payNotification.findUnique({
      where: { provider_eventId: { provider: 'wechat', eventId: event.id } },
    });
    if (duplicate) {
      if (duplicate.payloadHash !== digest)
        throw new ApiException('通知编号与报文冲突', 409);
      return;
    }
    try {
      await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const outTradeNo = event.resource.out_trade_no as string;
        const orderResult: unknown = await tx.payOrder.findUnique({
          where: { outTradeNo },
          include: { refund: true },
        });
        const order = orderResult as OrderWithRefund | null;
        if (!order || order.provider !== 'wechat')
          throw new ApiException('回调订单不存在', 404);
        this.gateway(order);
        if (kind === 'payment') {
          if (event.resource.trade_state !== 'SUCCESS')
            throw new ApiException('支付通知状态不匹配', 400);
          await this.state.payment(tx, order, event.resource);
        } else {
          if (
            !order.refund ||
            event.resource.mchid !== order.mchId ||
            `REFUND.${event.resource.refund_status}` !== event.eventType
          )
            throw new ApiException('退款通知关联不匹配', 400);
          await this.state.refund(tx, order, order.refund, event.resource);
        }
        await tx.payNotification.create({
          data: {
            provider: 'wechat',
            eventId: event.id,
            eventType: event.eventType,
            resourceNo:
              kind === 'payment' ? order.outTradeNo : order.refund!.outRefundNo,
            payloadHash: digest,
            processedAt: new Date(),
          },
        });
      });
    } catch (error) {
      if (!uniqueConflict(error)) throw error;
      const existing = await this.prisma.payNotification.findUnique({
        where: { provider_eventId: { provider: 'wechat', eventId: event.id } },
      });
      if (!existing || existing.payloadHash !== digest) throw error;
    }
  }
  async reconcile() {
    const now = new Date();
    const owner = randomUUID();
    const due = await this.prisma.payOrder.findMany({
      where: {
        syncAttempts: { lt: 10 },
        nextSyncAt: { lte: now },
        status: { in: ['CREATED', 'PAYING'] },
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
      },
      take: 50,
      orderBy: { nextSyncAt: 'asc' },
    });
    for (const order of due) {
      const claimTime = new Date();
      const claimed = await this.prisma.payOrder.updateMany({
        where: {
          id: order.id,
          syncAttempts: { lt: 10 },
          nextSyncAt: { lte: claimTime },
          OR: [{ leaseUntil: null }, { leaseUntil: { lt: claimTime } }],
        },
        data: { leaseOwner: owner, leaseUntil: new Date(Date.now() + 90000) },
      });
      if (!claimed.count) continue;
      try {
        await this.sync(order.id, owner);
      } catch {
        this.logger.warn(`Payment reconciliation deferred: ${order.id}`);
      } finally {
        const minutes = [1, 2, 5, 15, 30][Math.min(order.syncAttempts, 4)];
        await this.prisma.payOrder.updateMany({
          where: { id: order.id, leaseOwner: owner },
          data: {
            leaseOwner: null,
            leaseUntil: new Date(Date.now() + 2000),
            syncAttempts: { increment: 1 },
            nextSyncAt: new Date(Date.now() + minutes * 60000),
          },
        });
      }
    }
    const refunds = await this.prisma.payRefund.findMany({
      where: {
        syncAttempts: { lt: 10 },
        nextSyncAt: { lte: new Date() },
        status: { in: ['PENDING', 'PROCESSING', 'FAILED'] },
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
      },
      take: Math.max(0, 50 - due.length),
      orderBy: { nextSyncAt: 'asc' },
    });
    for (const refund of refunds) {
      const claimTime = new Date();
      const claimed = await this.prisma.payRefund.updateMany({
        where: {
          id: refund.id,
          syncAttempts: { lt: 10 },
          nextSyncAt: { lte: claimTime },
          OR: [{ leaseUntil: null }, { leaseUntil: { lt: claimTime } }],
        },
        data: { leaseOwner: owner, leaseUntil: new Date(Date.now() + 90000) },
      });
      if (!claimed.count) continue;
      if (!(await this.claimOrder(refund.payOrderId, owner))) {
        await this.prisma.payRefund.updateMany({
          where: { id: refund.id, leaseOwner: owner },
          data: {
            leaseOwner: null,
            leaseUntil: null,
            nextSyncAt: new Date(Date.now() + 60000),
          },
        });
        continue;
      }
      try {
        await this.sync(refund.payOrderId, owner);
      } catch {
        this.logger.warn(`Refund reconciliation deferred: ${refund.id}`);
      } finally {
        await this.releaseOrder(refund.payOrderId, owner);
        const minutes = [1, 2, 5, 15, 30][Math.min(refund.syncAttempts, 4)];
        await this.prisma.payRefund.updateMany({
          where: { id: refund.id, leaseOwner: owner },
          data: {
            leaseOwner: null,
            leaseUntil: null,
            syncAttempts: { increment: 1 },
            nextSyncAt: new Date(Date.now() + minutes * 60000),
          },
        });
      }
    }
  }
}
