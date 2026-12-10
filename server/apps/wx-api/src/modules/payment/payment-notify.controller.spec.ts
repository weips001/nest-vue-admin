import { ResponseInterceptor } from '@app/common';
import { PaymentService } from '@app/payment';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { WxExceptionFilter } from '../../common/filters/wx-exception.filter';
import { PaymentNotifyController } from './payment-notify.controller';

describe('WeChat notification HTTP contract', () => {
  it('keeps original request bytes and returns an unwrapped 204 only after persistence', async () => {
    const notify = jest.fn().mockResolvedValue(undefined);
    const module = await Test.createTestingModule({
      controllers: [PaymentNotifyController],
      providers: [
        { provide: PaymentService, useValue: { notify } },
        { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
        { provide: APP_FILTER, useClass: WxExceptionFilter },
      ],
    }).compile();
    const app = module.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('wx');
    await app.init();
    try {
      const raw = '{ "id": "signed-byte-order" }';
      const response = await request(app.getHttpServer())
        .post('/wx/payments/notify')
        .set('Content-Type', 'application/json')
        .send(raw);
      expect(notify.mock.calls[0][1].equals(Buffer.from(raw))).toBe(true);
      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      notify.mockRejectedValueOnce(new Error('database unavailable'));
      const failed = await request(app.getHttpServer())
        .post('/wx/payments/refunds/notify')
        .send({ id: 'event' });
      expect(failed.status).toBe(500);
      expect(failed.body).toEqual({
        code: 'FAIL',
        message: '通知处理失败，请重试',
      });
    } finally {
      await app.close();
    }
  });
});
