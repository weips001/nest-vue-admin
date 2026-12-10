import { ApiException } from '@app/common';
import { PrismaService } from '@app/database';
import { MemberService } from '@app/member';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { WxAuthService } from './modules/auth/auth.service';

describe('wx HTTP boundary', () => {
  let app: INestApplication;
  const env = { ...process.env };
  const members = {
    me: jest
      .fn()
      .mockResolvedValue({ id: 'member', nickName: '昵称', avatarUrl: '' }),
    updateMe: jest.fn().mockResolvedValue({ id: 'member' }),
  };
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.WX_AUTH_MODE = 'mock';
    process.env.WX_PAY_MODE = 'disabled';
    process.env.WX_JWT_SECRET = 'wx-test-signing-key'.repeat(3);
    // Import after selecting env to exercise the actual conditional module wiring.
    // Jest runs this project as CommonJS; defer require until env selection.
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { AppModule } =
      require('./app.module') as typeof import('./app.module');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $on: jest.fn() })
      .overrideProvider(MemberService)
      .useValue(members)
      .overrideProvider(WxAuthService)
      .useValue({
        authenticate: jest.fn((token: string) => {
          if (token !== 'member-token')
            throw new ApiException('登录已失效', 401);
          return Promise.resolve({
            id: 'member',
            sessionId: 'session',
            tokenVersion: 0,
          });
        }),
        mockLogin: jest.fn().mockResolvedValue({ user: { id: 'member' } }),
        login: jest.fn(),
      })
      .compile();
    app = module.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('wx');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterAll(async () => {
    if (app) await app.close();
    process.env = env;
  });
  it('public visitor home is enveloped and declares modes without a session', async () => {
    const response = await request(app.getHttpServer())
      .get('/wx/home')
      .expect(200);
    expect(response.body).toEqual({
      code: 200,
      message: '操作成功',
      data: {
        title: '小程序通用模板',
        description: '微信登录、个人资料和支付体验',
        authMode: 'mock',
        paymentMode: 'disabled',
      },
    });
    await request(app.getHttpServer()).get('/wx/health').expect(200);
  });
  it('default guard rejects no token and admin token, allows current member', async () => {
    await request(app.getHttpServer()).get('/wx/users/me').expect(401);
    await request(app.getHttpServer())
      .get('/wx/users/me')
      .set('Authorization', 'Bearer admin-token')
      .expect(401);
    const response = await request(app.getHttpServer())
      .get('/wx/users/me')
      .set('Authorization', 'Bearer member-token')
      .expect(200);
    expect((response.body as { data: { id: string } }).data.id).toBe('member');
  });
  it('validates trimmed nickname and forbids client identity/status fields', async () => {
    await request(app.getHttpServer())
      .put('/wx/users/me')
      .set('Authorization', 'Bearer member-token')
      .send({ nickName: '   ' })
      .expect(400);
    await request(app.getHttpServer())
      .put('/wx/users/me')
      .set('Authorization', 'Bearer member-token')
      .send({ nickName: null })
      .expect(400);
    await request(app.getHttpServer())
      .put('/wx/users/me')
      .set('Authorization', 'Bearer member-token')
      .send({ status: '0', openId: 'forged' })
      .expect(400);
    await request(app.getHttpServer())
      .put('/wx/users/me')
      .set('Authorization', 'Bearer member-token')
      .send({ nickName: '  你好  ' })
      .expect(200);
    expect(members.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'member' }),
      expect.objectContaining({ nickName: '你好' }),
    );
  });
  it('does not mount administrator routes and exposes explicit development mock login', async () => {
    await request(app.getHttpServer()).get('/wx/sys/user').expect(404);
    await request(app.getHttpServer())
      .post('/wx/auth/mock-login')
      .send({ openId: 'client-controlled' })
      .expect(201);
  });
});
