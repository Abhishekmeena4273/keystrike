import { describe, it, expect } from 'vitest';
import { resolvePlaqueOverlaps } from '../src/render/plaqueLayout';

describe('resolvePlaqueOverlaps', () => {
  it('separates vertically overlapping plaques within viewport bounds', () => {
    const out = resolvePlaqueOverlaps(
      [
        { id: 1, x: 100, y: 200, w: 90, h: 28 },
        { id: 2, x: 110, y: 208, w: 90, h: 28 },
      ],
      { minX: 8, maxX: 800, minY: 66, maxY: 600 },
      4
    );
    const a = out[0];
    const b = out[1];
    const verticalGap = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    expect(verticalGap).toBeGreaterThanOrEqual(3);
  });

  it('keeps pinned locked plaques stationary while shifting neighbors', () => {
    const out = resolvePlaqueOverlaps(
      [
        { id: 1, x: 100, y: 200, w: 90, h: 28, pinned: true },
        { id: 2, x: 100, y: 205, w: 90, h: 28 },
      ],
      { minX: 8, maxX: 800, minY: 66, maxY: 600 }
    );
    expect(out[0].y).toBe(200);
    expect(out[1].y).not.toBe(205);
  });
});
