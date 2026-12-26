/**
 * How many dots the diagrams draw per cluster, and how many of them act.
 * These are illustrative on purpose: they are NOT the real node count or
 * threshold, which the site never shows (it writes "t-of-n").
 */
export const DOTS = 7;
export const DOTS_ACTING = 4;

/** Positions of the dots of one cluster, on a circle, first dot on top. */
export const clusterDots = (cx: number, cy: number, radius: number) =>
  Array.from({ length: DOTS }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / DOTS;
    return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
  });
