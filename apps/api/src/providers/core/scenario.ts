import { ProviderCallError } from './types';

/**
 * Deterministic fixture scenarios. A fixture adapter reads a trigger from a field of the input (a reference, a name, an id: whatever the port documents): the suffix after `#`.
 *   #decline   the provider says no (a normal business outcome, returned as data by the port)
 *   #timeout   every attempt times out (retryable; ends as TIMEOUT)
 *   #flaky     the first attempt times out, the next succeeds (exercises retry)
 *   #duplicate the provider reports the request was already processed
 *   #malformed the provider answers with an unparseable body (BAD_RESPONSE, not retryable)
 *   #down      the provider is unavailable (503, retryable)
 */
export type Scenario = 'ok' | 'decline' | 'timeout' | 'flaky' | 'duplicate' | 'malformed' | 'down';
export const scenarioOf = (...vals: Array<string | undefined>): Scenario => {
  for (const v of vals) { const m = /#(decline|timeout|flaky|duplicate|malformed|down)\b/.exec(v ?? ''); if (m) return m[1] as Scenario; }
  return 'ok';
};
/** Throws what the scenario demands for a transport-level failure; returns when the call should proceed (ok / decline / duplicate are business outcomes handled by the adapter). */
export class ScenarioGate {
  private seen = new Map<string, number>();
  enter(scenario: Scenario, key: string): void {
    const n = (this.seen.get(key) ?? 0) + 1; this.seen.set(key, n);
    if (scenario === 'timeout') throw new ProviderCallError('TIMEOUT', true);
    if (scenario === 'flaky' && n === 1) throw new ProviderCallError('TIMEOUT', true);
    if (scenario === 'down') throw new ProviderCallError('PROVIDER_UNAVAILABLE', true, 503);
    if (scenario === 'malformed') throw new ProviderCallError('BAD_RESPONSE', false, 200);
  }
}
