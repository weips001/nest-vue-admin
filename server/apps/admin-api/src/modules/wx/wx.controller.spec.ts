import 'reflect-metadata';
import { PERMISSION_KEY } from '@app/common/constants/decorator.constant';
import { validate } from 'class-validator';
import { WxUserController, WxPaymentController } from './wx.controller';
import { RefundDto, UpdateWxUserStatusDto, UpdateWxUserRemarkDto } from './wx.dto';

describe('wx admin boundary', () => {
  it.each([
    [WxUserController, 'list', 'wx:user:list'],
    [WxUserController, 'detail', 'wx:user:detail'],
    [WxUserController, 'status', 'wx:user:status'],
    [WxUserController, 'remark', 'wx:user:update'],
    [WxPaymentController, 'list', 'wx:payment:list'],
    [WxPaymentController, 'detail', 'wx:payment:detail'],
    [WxPaymentController, 'sync', 'wx:payment:sync'],
    [WxPaymentController, 'refund', 'wx:payment:refund'],
  ])('protects %s.%s', (controller, method, permission) => {
    expect(Reflect.getMetadata(PERMISSION_KEY, controller.prototype[method])).toBe(permission);
  });

  it('passes authenticated administrator and stable retry key to refund', async () => {
    const service = { refund: jest.fn().mockResolvedValue({ refund: { status: 'PROCESSING' } }) };
    const controller = new WxPaymentController(service as never);
    await expect(controller.refund('order', { reason: '退款' }, 'retry-key', { id: 'admin' } as never)).resolves.toEqual({ refund: { status: 'PROCESSING' } });
    expect(service.refund).toHaveBeenCalledWith('order', 'admin', '退款', 'retry-key');
  });

  it('rejects unsupported status and oversized remarks/reasons', async () => {
    expect(await validate(Object.assign(new UpdateWxUserStatusDto(), { status: '2' }))).not.toHaveLength(0);
    expect(await validate(Object.assign(new UpdateWxUserRemarkDto(), { remark: 'a'.repeat(501) }))).not.toHaveLength(0);
    expect(await validate(Object.assign(new RefundDto(), { reason: ' ' }))).not.toHaveLength(0);
    expect(await validate(Object.assign(new RefundDto(), { reason: 'a'.repeat(81) }))).not.toHaveLength(0);
  });
});
