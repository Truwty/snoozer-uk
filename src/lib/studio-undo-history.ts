export type UndoHistory<T> = {
  past: T[];
  lastEditAt: number;
};

/**
 * Treat a short burst of keystrokes as one undo step. Discrete edits made
 * after the grouping window still create their own snapshots.
 */
export function appendUndoSnapshot<T>(
  past: readonly T[],
  previous: T,
  lastEditAt: number,
  now: number,
  groupingWindowMs = 700,
): UndoHistory<T> {
  if (lastEditAt > 0 && now - lastEditAt <= groupingWindowMs) {
    return { past: [...past], lastEditAt: now };
  }

  return {
    past: [...past.slice(-29), previous],
    lastEditAt: now,
  };
}
