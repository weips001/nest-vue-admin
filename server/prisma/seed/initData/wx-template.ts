import { PrismaClient } from '@prisma/client';

/** Incremental template seed: only creates missing records and leaves operator edits intact. */
export async function initWxTemplate(prisma: PrismaClient) {
  const root = await prisma.sysMenu.upsert({
    where: { name: 'wx' },
    update: {},
    create: { name: 'wx', path: '/wx', auth: 'wx', component: 'views/layout/basic.vue', sort: 20, status: '0' },
  });
  const user = await prisma.sysMenu.upsert({
    where: { name: 'wx-user' },
    update: {},
    create: { name: 'wx-user', parentId: root.id, path: '/wx/user', auth: 'wx:user', component: 'views/wx/user/user.vue', sort: 0, status: '0' },
  });
  const payment = await prisma.sysMenu.upsert({
    where: { name: 'wx-payment' },
    update: {},
    create: { name: 'wx-payment', parentId: root.id, path: '/wx/payment', auth: 'wx:payment', component: 'views/wx/payment/payment.vue', sort: 1, status: '0' },
  });
  for (const [menu, title, icon] of [[root, '小程序', 'ri:mini-program-line'], [user, '会员管理', 'ri:user-line'], [payment, '支付记录', 'ri:refund-2-line']] as const)
    await prisma.sysMenuMeta.upsert({ where: { sysMenuId: menu.id }, update: {}, create: { sysMenuId: menu.id, title, icon, closeTab: true } });
  const buttons: Record<string, string[]> = {
    'wx-user': ['wx:user:list', 'wx:user:detail', 'wx:user:status', 'wx:user:update'],
    'wx-payment': ['wx:payment:list', 'wx:payment:detail', 'wx:payment:sync', 'wx:payment:refund'],
  };
  for (const [menuName, auths] of Object.entries(buttons)) {
    const menu = menuName === 'wx-user' ? user : payment;
    for (const auth of auths) await prisma.sysMenuBtn.upsert({ where: { auth_sysMenuId: { auth, sysMenuId: menu.id } }, update: {}, create: { name: auth.split(':').at(-1) ?? auth, auth, sysMenuId: menu.id } });
  }
  const dicts = [
    ['payProvider', '支付渠道', [['模拟支付', 'mock'], ['微信支付', 'wechat']]],
    ['payStatus', '支付状态', [['待支付', 'CREATED'], ['支付中', 'PAYING'], ['已支付', 'PAID'], ['已关闭', 'CLOSED']]],
    ['refundStatus', '退款状态', [['待处理', 'PENDING'], ['处理中', 'PROCESSING'], ['退款成功', 'SUCCESS'], ['退款失败', 'FAILED'], ['已关闭', 'CLOSED'], ['异常', 'ABNORMAL']]],
  ] as const;
  for (const [code, name, details] of dicts) {
    const dict = await prisma.sysDict.upsert({ where: { code }, update: {}, create: { code, name, sort: 100, status: '0', createBy: 'nva' } });
    for (const [label, value] of details) await prisma.sysDictDetail.upsert({ where: { value_sysDictCode: { value, sysDictCode: code } }, update: {}, create: { label, value, sort: details.findIndex(item => item[1] === value), status: '0', sysDictCode: code, createBy: 'nva' } });
    void dict;
  }
}
