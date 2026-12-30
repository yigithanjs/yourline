import type { RatingProgressScope } from "@/lib/api/contracts/rating-progress";

const pending = new Map<string, Promise<void>>();

// A full snapshot must not race an increment for the same account and mode.
// Other tabs share the lock in supporting browsers. Keep a fallback for tests
// and browsers without Web Locks. Failure cannot leave the queue blocked.
export async function queueRatingSync<T>(
  owner: string,
  scope: RatingProgressScope,
  operation: () => Promise<T>,
): Promise<T> {
  const key = "yourline.rating." + scope + "." + owner;
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    let started = false;
    try {
      return await navigator.locks.request(key, () => {
        started = true;
        return operation();
      });
    } catch (error) {
      // Private browsing may deny locks. Never replay a started increment.
      if (started) throw error;
    }
  }
  const result = (pending.get(key) ?? Promise.resolve()).then(operation);
  const tail = result.then(() => {}, () => {});
  pending.set(key, tail);
  void tail.then(() => {
    if (pending.get(key) === tail) pending.delete(key);
  });
  return result;
}
