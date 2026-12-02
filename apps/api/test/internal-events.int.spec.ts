import { createCtx, TestCtx } from './harness';
import { OutboxService, emitInternalEvent } from '../src/outbox/outbox-public';

/** G-P1-02: the INTERNAL contract-event emitter. A payload that fails its contract is never written; a duplicate step is written once; rows are delivered (SENT), never dead-lettered. */
describe('G-P1-02 internal contract events', () => {
  let c: TestCtx;
  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => { await c.reset(); });

  it('validates, dedupes and delivers', async () => {
    const at = new Date().toISOString();
    expect(await emitInternalEvent(c.prisma, { type: 'FraudCaseOpened', aggregateType: 'FraudCase', aggregateId: 'fc_1', dedupeKey: 'fc_1', data: { caseId: 'fc_1', market: 'EG', surface: 'REWARD', band: 'HIGH', at } })).toBe(true);
    expect(await emitInternalEvent(c.prisma, { type: 'FraudCaseOpened', aggregateType: 'FraudCase', aggregateId: 'fc_1', dedupeKey: 'fc_1', data: { caseId: 'fc_1', market: 'EG', surface: 'REWARD', band: 'HIGH', at } })).toBe(false); // same step
    expect(await emitInternalEvent(c.prisma, { type: 'FraudCaseOpened', aggregateType: 'FraudCase', aggregateId: 'fc_2', dedupeKey: 'fc_2', data: { caseId: 'fc_2', surface: 'NOT_A_SURFACE', at } })).toBe(false); // off-contract: never written
    expect(await emitInternalEvent(c.prisma, { type: 'AssistantConversationEscalated', aggregateType: 'AssistantSession', aggregateId: 's1', dedupeKey: 's1', data: { sessionRef: 's1', reasonCode: 'user request with text', at } })).toBe(false); // free text in a code field
    expect(await c.prisma.outboxEvent.count()).toBe(1);
    const r = await c.get(OutboxService).processBatch();
    expect(r).toMatchObject({ processed: 1, sent: 1, failed: 0, dead: 0 });
  });
});
