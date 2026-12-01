import type { ProfileContent } from "./profile";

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
 * Rebase local Studio edits onto the newest saved draft without overwriting
 * another editor's changes to the same top-level field.
 */
export function rebaseProfileContent(
  base: ProfileContent,
  local: ProfileContent,
  remote: ProfileContent,
): { content: ProfileContent; conflicts: (keyof ProfileContent)[] } {
  const content = { ...remote };
  const conflicts: (keyof ProfileContent)[] = [];

  for (const key of Object.keys(local) as (keyof ProfileContent)[]) {
    const localChanged = !sameValue(local[key], base[key]);
    if (!localChanged) continue;

    const remoteChanged = !sameValue(remote[key], base[key]);
    if (remoteChanged && !sameValue(remote[key], local[key])) {
      conflicts.push(key);
      continue;
    }

    (content as Record<keyof ProfileContent, unknown>)[key] = local[key];
  }

  return { content, conflicts };
}
