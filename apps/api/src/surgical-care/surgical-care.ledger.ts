/** Largest-remainder split of `total` by weight (integer minor units; parts always sum to `total`). */
export function splitByWeight(weights: Record<string, number>, total: number): Record<string, number> {
  const keys = Object.keys(weights).sort();
  const sum = keys.reduce((a, k) => a + weights[k], 0);
  if (!keys.length || sum <= 0) return total ? { UNALLOCATED: total } : {};
  const out: Record<string, number> = {};
  const rem: Array<[string, number]> = [];
  let used = 0;
  for (const k of keys) {
    const n = total * weights[k];
    out[k] = Math.floor(n / sum);
    used += out[k];
    rem.push([k, n % sum]);
  }
  rem.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  for (let i = 0; i < total - used; i++) out[rem[i][0]] += 1;
  return out;
}

/** Allocation of one entry as the difference between the cumulative splits before and after it, so a full refund returns every provider to zero. */
export function allocationDelta(weights: Record<string, number>, netBefore: number, amount: number): Record<string, number> {
  const before = splitByWeight(weights, netBefore);
  const after = splitByWeight(weights, netBefore + amount);
  return Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(after)])].map((k) => [k, (after[k] ?? 0) - (before[k] ?? 0)]));
}
