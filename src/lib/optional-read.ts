export function resolveOptionalWithin<T>(
  request: PromiseLike<T>,
  fallback: T,
  timeoutMs = 1_500,
): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const finish = (value: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(fallback), timeoutMs);
    Promise.resolve(request).then(finish, () => finish(fallback));
  });
}
