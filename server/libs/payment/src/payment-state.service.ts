import { BadRequestException } from '@nestjs/common';
import { PayOrder, PayRefund, Prisma } from '@prisma/client';
import { WechatResource } from './gateways/wechat-pay.gateway';

export class PaymentStateService {
  async payment(
    tx: Prisma.TransactionClient,
    order: PayOrder,
    evidence: WechatResource,
  ) {
    if (
      evidence.out_trade_no !== order.outTradeNo ||
      evidence.appid !== order.appId ||
      evidence.mchid !== order.mchId ||
      evidence.amount?.total !== order.amountCents ||
      evidence.amount?.currency !== order.currency ||
      evidence.payer?.openid !== order.payerOpenId
    )
      throw new BadRequestException('支付凭据与订单不匹配');
    if (['SUCCESS', 'REFUND'].includes(evidence.trade_state)) {
      const time = new Date(evidence.success_time);
      if (
        typeof evidence.transaction_id !== 'string' ||
        !evidence.transaction_id ||
        evidence.transaction_id.length > 64 ||
        Number.isNaN(time.getTime()) ||
        (order.transactionId && order.transactionId !== evidence.transaction_id)
      )
        throw new BadRequestException('支付交易编号或时间不匹配');
      await tx.payOrder.updateMany({
        where: { id: order.id, status: { not: 'PAID' } },
        data: {
          status: 'PAID',
          transactionId: evidence.transaction_id,
          paidAt: time,
        },
      });
    } else if (
      ['CLOSED', 'REVOKED', 'PAYERROR'].includes(evidence.trade_state) &&
      order.status !== 'PAID'
    ) {
      await tx.payOrder.updateMany({
        where: { id: order.id, status: { not: 'PAID' } },
        data: { status: 'CLOSED', closedAt: new Date() },
      });
    }
  }
  async refund(
    tx: Prisma.TransactionClient,
    order: PayOrder,
    refund: PayRefund,
    evidence: WechatResource,
  ) {
    const status = evidence.refund_status || evidence.status;
    if (evidence.mchid !== undefined && evidence.mchid !== order.mchId)
      throw new BadRequestException('退款商户不匹配');
    if (
      evidence.out_trade_no !== order.outTradeNo ||
      evidence.out_refund_no !== refund.outRefundNo ||
      evidence.transaction_id !== order.transactionId ||
      evidence.amount?.total !== order.amountCents ||
      evidence.amount?.refund !== refund.amountCents ||
      evidence.amount?.currency !== 'CNY' ||
      typeof evidence.refund_id !== 'string' ||
      !evidence.refund_id ||
      evidence.refund_id.length > 64 ||
      (refund.refundId && refund.refundId !== evidence.refund_id)
    )
      throw new BadRequestException('退款凭据与原交易不匹配');
    if (
      !['PROCESSING', 'SUCCESS', 'CLOSED', 'ABNORMAL'].includes(status) ||
      refund.status === 'SUCCESS'
    )
      return;
    const refundedAt =
      status === 'SUCCESS' ? new Date(evidence.success_time) : undefined;
    if (refundedAt && Number.isNaN(refundedAt.getTime()))
      throw new BadRequestException('退款成功时间无效');
    // A delayed acknowledgement cannot revert an exception or completed refund.
    const allowed =
      status === 'SUCCESS'
        ? ['PENDING', 'PROCESSING', 'FAILED', 'CLOSED', 'ABNORMAL']
        : status === 'PROCESSING'
          ? ['PENDING', 'FAILED']
          : ['PENDING', 'PROCESSING', 'FAILED'];
    await tx.payRefund.updateMany({
      where: { id: refund.id, status: { in: allowed } },
      data: { status, refundId: evidence.refund_id, refundedAt },
    });
  }
}
