export type UndoHistory<T> = {
  past: T[];
  lastEditAt: number;
  lastEditKey: string | null;
};

/**
 * Group only consecutive edits to the same text field. Discrete editor
 * operations always retain their own undo snapshot.
 */
export function appendUndoSnapshot<T>(
  past: readonly T[],
  previous: T,
  lastEditAt: number,
  lastEditKey: string | null,
  now: number,
  groupKey: string | null,
  groupingWindowMs = 700,
): UndoHistory<T> {
  if (groupKey !== null && groupKey === lastEditKey
    && lastEditAt > 0 && now - lastEditAt <= groupingWindowMs) {
    return { past: [...past], lastEditAt: now, lastEditKey: groupKey };
  }

  return {
    past: [...past.slice(-29), previous],
    lastEditAt: groupKey === null ? 0 : now,
    lastEditKey: groupKey,
  };
}
