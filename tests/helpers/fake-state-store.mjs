// An in-process stand-in for the STATE Durable Object namespace the Scott / Rob / Sean workers use.
// One StateStore instance per namespace (as idFromName('record') gives in production); requests are
// serialised the way blockConcurrencyWhile serialises them; storage is structured-cloned like DO storage.
export function fakeStateStore(StateStore, getEnv) {
  const storage = new Map();
  let chain = Promise.resolve();
  const ctx = {
    storage: {
      async get(k) { return storage.has(k) ? structuredClone(storage.get(k)) : undefined; },
      async put(k, v) { storage.set(k, structuredClone(v)); },
    },
    blockConcurrencyWhile(fn) { const p = chain.then(fn); chain = p.catch(() => {}); return p; },
    waitUntil() {},
  };
  let instance = null;
  return {
    storage,
    idFromName: (name) => name,
    get: () => ({ fetch: (url, init) => (instance ||= new StateStore(ctx, getEnv())).fetch(new Request(url, init)) }),
  };
}
