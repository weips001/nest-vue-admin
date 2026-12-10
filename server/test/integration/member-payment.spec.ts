import { PrismaClient } from '@prisma/client';
import { PrismaService } from '@app/database';
import { MemberService } from '@app/member';
import { PaymentService } from '@app/payment';
import { WxAuthService } from '../../apps/wx-api/src/modules/auth/auth.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { WechatService } from '@app/wechat';
import { randomUUID } from 'node:crypto';

const appId=`test-${randomUUID()}`;
const cfg:any={authMode:'mock',appId,jwtSecret:randomUUID()+randomUUID(),accessTtl:1800,refreshTtl:604800};
const paymentConfig:any={mode:'mock',appId,mchId:'mock',subject:'Integration',amountCents:1};
const db1=new PrismaClient(); const db2=new PrismaClient();
const members1=new MemberService(db1 as PrismaService); const members2=new MemberService(db2 as PrismaService);
const auth=(db:PrismaClient,member:MemberService)=>new WxAuthService(db as PrismaService,new JwtService(),new ConfigService({wx:cfg}),member,{} as WechatService);
const auth1=auth(db1,members1); const auth2=auth(db2,members2);
const payment1=new PaymentService(db1 as PrismaService,paymentConfig); const payment2=new PaymentService(db2 as PrismaService,paymentConfig);
let userId:string;
afterAll(async()=>{
  const users=await db1.wxUser.findMany({where:{appId},select:{id:true}}); const ids=users.map(u=>u.id);
  await db1.payRefund.deleteMany({where:{order:{wxUserId:{in:ids}}}});
  await db1.payOrder.deleteMany({where:{wxUserId:{in:ids}}});
  await db1.wxSession.deleteMany({where:{wxUserId:{in:ids}}});
  await db1.wxUser.deleteMany({where:{id:{in:ids}}});
  await Promise.all([db1.$disconnect(),db2.$disconnect()]);
});
it('two independent services concurrently create one identity and rotate a refresh only once',async()=>{
  const sessions=await Promise.all([auth1.mockLogin(),auth2.mockLogin()]); userId=sessions[0].user.id;
  expect(sessions[1].user.id).toBe(userId);
  const results=await Promise.allSettled([auth1.refresh(sessions[0].refreshToken),auth2.refresh(sessions[0].refreshToken)]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
});
it('concurrent order and full refund requests preserve one stable record',async()=>{
  const orders=await Promise.all([payment1.create({id:userId},'template-demo','concurrent-order'),payment2.create({id:userId},'template-demo','concurrent-order')]);
  expect(orders[0].id).toBe(orders[1].id);
  await payment1.mockResult({id:userId},orders[0].id,'success');
  await Promise.all([payment1.refund(orders[0].id,'admin1','integration','r1'),payment2.refund(orders[0].id,'admin2','integration','r2')]);
  expect(await db1.payRefund.count({where:{payOrderId:orders[0].id}})).toBe(1);
  await payment2.sync(orders[0].id);
  expect((await payment1.detail(orders[0].id)).refund?.status).toBe('SUCCESS');
});
it('disabling through another process immediately rejects existing access and refresh tokens',async()=>{
  const session=await auth1.mockLogin();
  await members2.updateAdmin(userId,{status:'1'});
  await expect(auth1.authenticate(session.accessToken)).rejects.toThrow();
  await expect(auth1.refresh(session.refreshToken)).rejects.toThrow();
  await members2.updateAdmin(userId,{status:'0'});
  await expect(auth1.authenticate(session.accessToken)).rejects.toThrow();
});
