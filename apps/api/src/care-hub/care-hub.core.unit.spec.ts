import { CATEGORY_CODES, classify, deadlines, lanesFor, route } from './care-hub.core';

describe('care hub rules', () => {
  it('lanes are separated by role', () => {
    expect(lanesFor(['support'])).toEqual(['ORDINARY']);
    expect(lanesFor(['finance'])).toEqual(['FINANCIAL']);
    expect(lanesFor(['patient'])).toEqual([]);
    expect(lanesFor(['kiorly_support'])).toEqual([]);
    expect(lanesFor(['ops_admin'])).toHaveLength(6);
  });

  it('the server picks lane and severity; emergency words override the category', () => {
    expect(classify('PAYMENT_OR_REFUND', 'charged twice for one visit')).toMatchObject({ lane: 'FINANCIAL', severity: 'MEDIUM', emergency: false });
    expect(classify('BOOKING_PROBLEM', 'my father has chest pain and nobody answered')).toMatchObject({ lane: 'CLINICAL_SAFETY', severity: 'CRITICAL', emergency: true });
    for (const c of CATEGORY_CODES) expect(classify(c, 'something went wrong here').lane).toBeTruthy();
  });

  it('a critical case is due sooner than a low one', () => {
    const now = new Date('2027-01-01T00:00:00Z');
    expect(deadlines('CRITICAL', now).ackDueAt.getTime()).toBeLessThan(deadlines('LOW', now).ackDueAt.getTime());
    expect(deadlines('HIGH', now).resolveDueAt.toISOString()).toBe('2027-01-04T00:00:00.000Z');
  });

  it.each([
    ['where are my lab results', 'RESULTS'], ['عايز نتيجة التحليل', 'RESULTS'], ['I need a refund', 'PAYMENTS'], ['عندي شكوى', 'REPORT_PROBLEM'],
    ['show my prescription', 'PRESCRIPTIONS'], ['book a dentist', 'FIND_CARE'], ['عايز احجز', 'FIND_CARE'], ['my appointment tomorrow', 'APPOINTMENTS'],
    ['available hello', 'UNKNOWN'],
  ])('navigator %s -> %s', (text, intent) => { expect(route(text).intent).toBe(intent); });

  it.each(['should I stop my medicine', 'what dose of this', 'do I need surgery', 'محتاج عملية', 'is this serious'])('navigator never answers a clinical question: %s', (text) => {
    expect(route(text).intent).toBe('CLINICAL_QUESTION');
  });

  it('emergencies get no screen, only the emergency flag', () => {
    expect(route('severe bleeding, where is my booking')).toEqual({ intent: 'EMERGENCY', route: null, emergency: true });
  });
});
