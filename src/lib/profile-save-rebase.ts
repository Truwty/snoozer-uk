function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== "object" || left === null || typeof right !== "object" || right === null) return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right)
      && left.length === right.length
      && left.every((value, index) => sameValue(value, right[index]));
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord).sort();
  const rightKeys = Object.keys(rightRecord).sort();
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key, index) => key === rightKeys[index] && sameValue(leftRecord[key], rightRecord[key]));
}

/**
 * Rebase local editor changes onto a newer server value. Local edits are
 * retained unless the remote value changed the same field differently.
 */
export function rebaseProfileContent<T extends object>(
  base: T,
  local: T,
  remote: T,
): { content: T; conflicts: (keyof T)[] } {
  const content = Object.assign({}, remote) as T;
  const target = content as unknown as Record<keyof T, unknown>;
  const conflicts: (keyof T)[] = [];

  for (const key of Object.keys(local) as (keyof T)[]) {
    const localChanged = !sameValue(local[key], base[key]);
    if (!localChanged) continue;

    const remoteChanged = !sameValue(remote[key], base[key]);
    if (remoteChanged && !sameValue(remote[key], local[key])) {
      conflicts.push(key);
      continue;
    }

    target[key] = local[key];
  }

  return { content, conflicts };
}
