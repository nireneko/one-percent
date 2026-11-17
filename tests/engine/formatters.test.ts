import { describe, expect, it } from 'vitest';
import { formatCompactNumber, formatSpeedrunTime } from '../../src/engine/formatters';

describe('formatters', () => {
  it('formats speedrun milliseconds into MM:SS.cc', () => {
    expect(formatSpeedrunTime(0)).toBe('00:00.00');
    expect(formatSpeedrunTime(522150)).toBe('08:42.15');
    expect(formatSpeedrunTime(3661090)).toBe('61:01.09');
  });

  it('formats large incremental numbers compactly', () => {
    expect(formatCompactNumber(0)).toBe('0');
    expect(formatCompactNumber(42.4)).toBe('42.4');
    expect(formatCompactNumber(1250)).toBe('1.25K');
    expect(formatCompactNumber(41916300)).toBe('41.92M');
    expect(formatCompactNumber(3_500_000_000)).toBe('3.50B');
  });
});
