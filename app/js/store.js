// Tiny IndexedDB wrapper. Everything the user creates is written here first
// (offline-first), then copied to the backend by sync.js when there is a network.
// Falls back to memory if IndexedDB is unavailable (e.g. some private modes).

const DB_NAME = 'linebalance';
const DB_VERSION = 1;
const STORES = ['operators', 'operations', 'bundles', 'scans', 'moves', 'outbox', 'meta'];

let dbPromise = null;
const memory = Object.fromEntries(STORES.map((s) => [s, new Map()]));
let useMemory = typeof indexedDB === 'undefined';

function open() {
  if (useMemory) return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch { useMemory = true; resolve(null); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { useMemory = true; resolve(null); };
    });
  }
  return dbPromise;
}

function tx(db, store, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const req = fn(s);
    t.oncomplete = () => resolve(req && req.result);
    t.onerror = () => reject(t.error);
  });
}

export async function put(store, value) {
  const db = await open();
  if (!db) { memory[store].set(value.id, structuredClone(value)); return value; }
  await tx(db, store, 'readwrite', (s) => s.put(value));
  return value;
}

export async function get(store, id) {
  const db = await open();
  if (!db) return structuredClone(memory[store].get(id));
  return tx(db, store, 'readonly', (s) => s.get(id));
}

export async function all(store) {
  const db = await open();
  if (!db) return [...memory[store].values()].map((v) => structuredClone(v));
  return tx(db, store, 'readonly', (s) => s.getAll());
}

export async function del(store, id) {
  const db = await open();
  if (!db) { memory[store].delete(id); return; }
  await tx(db, store, 'readwrite', (s) => s.delete(id));
}

export async function getMeta(key, fallback = null) {
  const row = await get('meta', key);
  return row ? row.value : fallback;
}

export function setMeta(key, value) {
  return put('meta', { id: key, value });
}

export function uuid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// Queue a change for the backend. Same id = latest write wins (upsert).
export function enqueue(table, row) {
  return put('outbox', { id: `${table}:${row.id}`, table, row, queued_at: new Date().toISOString() });
}

/** Write many rows in one transaction (demo load, ticket batches). */
export async function putMany(store, rows) {
  const db = await open();
  if (!db) { for (const r of rows) memory[store].set(r.id, structuredClone(r)); return; }
  await new Promise((resolve, reject) => {
    const t = db.transaction(store, 'readwrite');
    const s = t.objectStore(store);
    for (const r of rows) s.put(r);
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
  });
}

export async function clear(store) {
  const db = await open();
  if (!db) { memory[store].clear(); return; }
  await tx(db, store, 'readwrite', (s) => s.clear());
}
