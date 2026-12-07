import { describe, expect, it } from '@jest/globals';
import { AssistantCostService } from './assistant.cost.service';

/**
 * Concurrent dim budget reservation: only one of two racing reserves may succeed
 * when the cap allows a single floor increment.
 */
describe('AssistantCostService.reserveDim (atomic)', () => {
  it('refuses a second concurrent reserve that would exceed the cap', async () => {
    let cost = 0;
    const prisma = {
      $queryRaw: async () => {
        // Simulate ON CONFLICT ... WHERE cost + reserve <= cap RETURNING
        const reserve = 100;
        const cap = 150;
        if (cost + reserve <= cap) {
          cost += reserve;
          return [{ costMinor: cost }];
        }
        return [];
      },
      assistantCostDimDaily: {
        update: async () => ({}),
      },
    };
    const audit = { record: async () => undefined };
    const hub = {};
    const svc = new AssistantCostService(prisma as never, audit as never, hub as never);

    const results = await Promise.all([
      svc.reserveDim({ market: 'EG', dim: 'TENANT', dimKey: 'sub:race', reserveMinor: 100, cap: 150 }),
      svc.reserveDim({ market: 'EG', dim: 'TENANT', dimKey: 'sub:race', reserveMinor: 100, cap: 150 }),
    ]);
    const ok = results.filter((r) => r.ok);
    const bad = results.filter((r) => !r.ok);
    expect(ok.length).toBe(1);
    expect(bad.length).toBe(1);
    expect(cost).toBe(100);
  });
});
