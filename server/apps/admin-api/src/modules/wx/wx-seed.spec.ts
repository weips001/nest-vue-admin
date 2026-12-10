import { initWxTemplate } from '../../../../../prisma/seed/initData/wx-template';

describe('incremental wx seed', () => {
  it('creates missing values while preserving existing titles and role assignments on rerun', async () => {
    const records = new Map<string, Record<string, unknown>>();
    let id = 0;
    const model = (name: string) => ({
      findFirst: jest.fn(async ({ where }) => [...records.entries()].find(([key, row]) => key.startsWith(name) && where.OR.some((condition: Record<string, unknown>) => Object.entries(condition).every(([k, v]) => row[k] === v)))?.[1] ?? null),
      upsert: jest.fn(async ({ where, create, update }) => {
        const key = name + JSON.stringify(where);
        if (records.has(key)) return Object.assign(records.get(key)!, update);
        const row = { id: ++id, ...create }; records.set(key, row); return row;
      }),
      create: jest.fn(async ({ data }) => { const row = { id: ++id, ...data }; records.set(name + row.id, row); return row; }),
    });
    const prisma = { sysMenu: model('menu'), sysMenuMeta: model('meta'), sysMenuBtn: model('button'), sysDict: model('dict'), sysDictDetail: model('detail') };
    await initWxTemplate(prisma as never);
    const count = records.size;
    const meta = [...records.values()].find(row => row.title === '小程序');
    meta!.title = '自定义标题';
    await initWxTemplate(prisma as never);
    expect(records.size).toBe(count);
    expect(meta!.title).toBe('自定义标题');
    for (const delegate of Object.values(prisma)) for (const [args] of delegate.upsert.mock.calls) expect(args.update).toEqual({});
    expect([...records.values()].some(row => row.auth === 'wx:payment:refund')).toBe(true);
    expect([...records.values()].some(row => row.code === 'payProvider')).toBe(true);
  });
});
