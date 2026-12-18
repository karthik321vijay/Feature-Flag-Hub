/**
 * Tiny in-memory TTL cache for flag configs. Evaluation is the hot path, so we
 * avoid a database read on every call and invalidate on every flag change.
 * Limitation: per-process only. Use Redis if you run more than one instance.
 */
class TTLCache {
  constructor(ttlMs = 30_000) {
    this.ttlMs = ttlMs;
    this.store = new Map();
    this.hits = 0;
    this.misses = 0;
  }
  get(key) {
    const entry = this.store.get(key);
    if (!entry || entry.expires < Date.now()) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }
    this.hits += 1;
    return entry.value;
  }
  set(key, value) {
    this.store.set(key, { value, expires: Date.now() + this.ttlMs });
  }
  delete(key) { this.store.delete(key); }
  clear() { this.store.clear(); }
}

module.exports = { TTLCache, flagCache: new TTLCache() };
