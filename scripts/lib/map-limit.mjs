import { availableParallelism } from 'node:os';

// `fn` of every item, a few at a time, in the items' order. After a failure it starts no more,
// lets the running ones clean up, and throws the failure of the first item that had one.
export async function mapLimit(items, fn, limit = availableParallelism()) {
  const results = [];
  const failures = new Map();
  let next = 0;
  const worker = async () => {
    while (next < items.length && failures.size === 0) {
      const index = next++;
      try {
        results[index] = await fn(items[index]);
      } catch (error) {
        failures.set(index, error);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failures.size > 0) throw failures.get(Math.min(...failures.keys()));
  return results;
}
