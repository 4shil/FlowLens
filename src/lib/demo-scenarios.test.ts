import { describe, expect, it } from 'vitest';
import { BEHAVIORAL_SCENARIOS, buildScenarioPlan } from '../../scripts/generate-demo-sessions.mjs';

describe('Automated demo scenario plan', () => {
  it('allocates all 10 interactive behavioral scenarios summing to requested total', () => {
    const { plan, counts } = buildScenarioPlan(210);
    expect(plan).toHaveLength(210);
    expect(Object.keys(counts)).toEqual(BEHAVIORAL_SCENARIOS);
    for (const scenario of BEHAVIORAL_SCENARIOS) {
      expect(counts[scenario]).toBeGreaterThan(0);
    }
    const sum = Object.values(counts).reduce((acc, n) => acc + n, 0);
    expect(sum).toBe(210);
  });
});
