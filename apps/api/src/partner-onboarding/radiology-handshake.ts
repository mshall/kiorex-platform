/**
 * Radiology Passport handshake outcome for partner run-checks.
 * Production G-XP-01 client-credentials ping is not live — use KX_RADIOLOGY_HANDSHAKE=simulated for fixture PASSED.
 */
export type RadiologyHandshakeResult = {
  status: 'PASSED' | 'WARN';
  code: 'RADIOLOGY_PASSPORT_SIMULATED' | 'RADIOLOGY_PASSPORT_HANDSHAKE';
  detail: Record<string, unknown>;
};

export function radiologyPassportHandshake(env: NodeJS.ProcessEnv = process.env): RadiologyHandshakeResult {
  if (env.KX_RADIOLOGY_HANDSHAKE === 'simulated') {
    return {
      status: 'PASSED',
      code: 'RADIOLOGY_PASSPORT_SIMULATED',
      detail: { mode: 'SIMULATED', decisionRequired: true },
    };
  }
  return {
    status: 'WARN',
    code: 'RADIOLOGY_PASSPORT_HANDSHAKE',
    detail: { note: 'Use Passport client-credentials ping when G-XP-01 is live' },
  };
}
