// Brave (and some embedded frames) expose navigator.locks but deny requests with
// SecurityError "The request was denied.", which crashes the sign-in session refresh.
// Fall back to running the callback without a lock in that case.
if (typeof window !== "undefined" && window.navigator?.locks?.request) {
  const locks = window.navigator.locks;
  const original = locks.request.bind(locks) as (...a: unknown[]) => Promise<unknown>;
  (locks as unknown as { request: unknown }).request = async (...args: unknown[]) => {
    try {
      return await original(...args);
    } catch (e) {
      if (e instanceof DOMException && e.name === "SecurityError") {
        const cb = args[args.length - 1] as (lock: null) => unknown;
        return await cb(null);
      }
      throw e;
    }
  };
}
export {};
