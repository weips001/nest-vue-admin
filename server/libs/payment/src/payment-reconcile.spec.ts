import { PaymentService } from './payment.service';
describe('payment reconciliation lease', () => {
  it('skips a lease owned by another process', async () => {
    const db: any = {
      payOrder: {
        findMany: jest.fn().mockResolvedValue([{ id: 'o', syncAttempts: 0 }]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      payRefund: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new PaymentService(db, {} as any);
    const sync = jest.spyOn(service, 'sync');
    await service.reconcile();
    expect(sync).not.toHaveBeenCalled();
  });
  it('releases only its own lease, retains uncertain state and backs off on channel failure', async () => {
    const db: any = {
      payOrder: {
        findMany: jest.fn().mockResolvedValue([{ id: 'o', syncAttempts: 2 }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      payRefund: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new PaymentService(db, {} as any);
    jest.spyOn(service, 'sync').mockRejectedValue(new Error('timeout'));
    const before = Date.now();
    await service.reconcile();
    const released = db.payOrder.updateMany.mock.calls[1][0];
    expect(released.where.leaseOwner).toBe(
      db.payOrder.updateMany.mock.calls[0][0].data.leaseOwner,
    );
    expect(released.data.nextSyncAt.getTime()).toBeGreaterThanOrEqual(
      before + 5 * 60000,
    );
    expect(released.data).not.toHaveProperty('status');
    expect(db.payOrder.findMany.mock.calls[0][0]).toMatchObject({
      take: 50,
      where: { syncAttempts: { lt: 10 } },
    });
  });
  it('uses an independent refund attempt budget after payment attempts are exhausted', async () => {
    const db: any = {
      payOrder: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      payRefund: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'r', payOrderId: 'o', syncAttempts: 0 }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const service = new PaymentService(db, {} as any);
    const sync = jest.spyOn(service, 'sync').mockResolvedValue({} as any);
    await service.reconcile();
    expect(sync).toHaveBeenCalledWith('o', expect.any(String));
    expect(db.payRefund.updateMany.mock.calls[1][0].data.syncAttempts).toEqual({
      increment: 1,
    });
  });
  it('does not spend refund recovery attempts when an order synchronization is already running', async () => {
    const db: any = {
      payOrder: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      payRefund: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'r', payOrderId: 'o', syncAttempts: 0 }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const service = new PaymentService(db, {} as any);
    const sync = jest.spyOn(service, 'sync').mockResolvedValue({} as any);
    await service.reconcile();
    expect(sync).not.toHaveBeenCalled();
    expect(db.payRefund.updateMany.mock.calls[1][0].data).not.toHaveProperty(
      'syncAttempts',
    );
  });
  it('starts every batch item lease when that item is claimed', async () => {
    jest.useFakeTimers();
    const claims: Date[] = [];
    const db: any = {
      payOrder: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'first', syncAttempts: 0 },
          { id: 'second', syncAttempts: 0 },
        ]),
        updateMany: jest.fn(async ({ data }) => {
          if (data.leaseOwner) {
            expect(data.leaseUntil.getTime()).toBeGreaterThan(Date.now());
            claims.push(data.leaseUntil);
          }
          return { count: 1 };
        }),
      },
      payRefund: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new PaymentService(db, {} as any);
    jest.spyOn(service, 'sync').mockImplementation(async () => {
      jest.advanceTimersByTime(120000);
      return {} as any;
    });
    try {
      await service.reconcile();
      expect(claims[1]!.getTime() - claims[0]!.getTime()).toBe(120000);
    } finally {
      jest.useRealTimers();
    }
  });
});
