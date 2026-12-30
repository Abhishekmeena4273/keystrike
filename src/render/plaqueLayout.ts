export interface PlaqueBox {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  pinned?: boolean;
}

export interface PlaqueBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Lightweight iterative collision-avoidance pass so enemy word plaques never
 * obscure each other, while keeping pinned (locked) words strictly stable.
 */
export function resolvePlaqueOverlaps(
  boxes: PlaqueBox[],
  bounds: PlaqueBounds,
  gap = 6,
  iterations = 6
): PlaqueBox[] {
  const out = boxes.map((b) => ({
    ...b,
    x: clamp(b.x, bounds.minX, Math.max(bounds.minX, bounds.maxX - b.w)),
    y: clamp(b.y, bounds.minY, Math.max(bounds.minY, bounds.maxY - b.h)),
  }));

  for (let iter = 0; iter < iterations; iter++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i];
        const b = out[j];
        const overlapX = Math.min(a.x + a.w + gap, b.x + b.w + gap) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h + gap, b.y + b.h + gap) - Math.max(a.y, b.y);
        if (overlapX > 0 && overlapY > 0) {
          const push = overlapY + 1;
          const aCenter = a.y + a.h / 2;
          const bCenter = b.y + b.h / 2;
          const dir = aCenter <= bCenter ? -1 : 1;

          if (a.pinned && !b.pinned) {
            b.y = clamp(b.y - dir * push, bounds.minY, Math.max(bounds.minY, bounds.maxY - b.h));
          } else if (b.pinned && !a.pinned) {
            a.y = clamp(a.y + dir * push, bounds.minY, Math.max(bounds.minY, bounds.maxY - a.h));
          } else if (!a.pinned && !b.pinned) {
            const half = push * 0.5;
            a.y = clamp(a.y + dir * half, bounds.minY, Math.max(bounds.minY, bounds.maxY - a.h));
            b.y = clamp(b.y - dir * half, bounds.minY, Math.max(bounds.minY, bounds.maxY - b.h));
          }
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  return out;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
