import { PrismaClient } from '@prisma/client';
import { initWxTemplate } from './initData/wx-template';

const prisma = new PrismaClient();
initWxTemplate(prisma)
  .then(() => console.log('小程序模板增量数据初始化完成'))
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
