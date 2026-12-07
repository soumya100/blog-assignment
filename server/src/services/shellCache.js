// Coalesce concurrent shell loads and cache only successfully resolved HTML.
function createShellCache({ ttl = 30000, now = Date.now } = {}) {
  const entries = new Map();
  return {
    async get(key, load) {
      const existing = entries.get(key);
      if (existing?.pending) return await existing.pending;
      if (existing && now() - existing.loadedAt < ttl) return existing.html;
      const entry = { pending: Promise.resolve().then(load) };
      entries.set(key, entry);
      try {
        const html = await entry.pending;
        entry.html = html;
        entry.loadedAt = now();
        delete entry.pending;
        return html;
      } catch (error) {
        // Compare cache-entry identity, never an unresolved promise.
        if (entries.get(key) === entry) entries.delete(key);
        throw error;
      }
    },
  };
}
module.exports = { createShellCache };
