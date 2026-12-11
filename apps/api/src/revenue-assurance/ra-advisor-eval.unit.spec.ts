import { FakeAiProvider, narrativeIsGrounded } from '../ai-gateway/ai-gateway-public';
import { ADVISOR_STEPS } from './ra-rules';

/** Evaluation of the advisor on synthetic facts: the mock provider must always pass the guard, and the guard must stop the known bad shapes. */
const facts = (rule: string, exposureMinor: number | null = 125_000) =>
  JSON.stringify({ completion: 'SINGLE_SOURCE', liveEvidence: 1, findings: [{ rule, severity: 'HIGH', exposureMinor, currency: 'EGP' }], steps: [ADVISOR_STEPS[rule]] });
const sample = facts('OVERDUE_OBLIGATION');

describe('revenue advisor evaluation', () => {
  const mock = new FakeAiProvider();
  it.each(Object.keys(ADVISOR_STEPS).flatMap((r) => [[r, 'en'], [r, 'ar']] as const))('mock wording of %s (%s) is grounded and names the rule and the step', async (rule, lang) => {
    const text = await mock.summarize(facts(rule), lang);
    expect(narrativeIsGrounded(text, facts(rule))).toBe(true);
    expect(text).toContain(rule);
    expect(text).toContain(ADVISOR_STEPS[rule]!);
  });

  it.each([
    ['restates a given figure', 'An amount of 125000 is overdue; follow the agreed process.', true],
    ['gives the figure in Arabic digits', 'المبلغ المتأخر ١٢٥٠٠٠ ويحتاج مراجعة.', true],
    ['invents a figure', 'About 130000 is overdue.', false],
    ['converts the unit', 'An amount of 1250 EGP is overdue.', false],
    ['adds a percentage', 'There is a 90% chance this is a missed fee.', false],
    ['accuses in English', 'The hospital committed fraud.', false],
    ['accuses in Arabic', 'هذا احتيال من المستشفى.', false],
    ['says nothing', '   ', false],
    ['runs too long', 'review '.repeat(400), false],
  ])('guard: %s', (_name, text, accepted) => {
    expect(narrativeIsGrounded(text, sample)).toBe(accepted);
  });
});
