/* =====================================================================
   セーブの 保存まわり（スロット 3つ）— 画面を ふくまない。node から そのまま テストできる
   - 外へは なにも 送らない。ぜんぶ この 端末の 中（IndexedDB ＋ localStorage）
   - 1スロットに つき 3つの きろく（キーは kukumajo:slot:v2:<番号>:<部分>）
       data … あそびの きろく ぜんぶ（星・ドラゴン・コーデ・各モード。App の persist が 書く けしき と おなじ）
       meta … スロットの 名前・つくった日・最終バックアップ日・キャラ変更の かいすう（Root と App が 書く）
       prereset / prerestore … 「さいしょから」「コードで もどす」の 直前の 控え
   - 書くときは localStorage（すぐ）＋ IndexedDB（すこし あと）の 両方。読むときは あたらしい ほうを とり、
     ふるい ほうが あれば なおす。どちらか 片方が きえても、もう 片方から もどる
   - 以前の セーブ（kukumajo:save:v1）は 初回に スロット1へ コピーするだけ。もとの きろくは けさない
     （「データを すべて けす」だけが けす）
   ===================================================================== */
export const SLOT_COUNT = 3;
export const SLOT_IDS = [1, 2, 3];
export const LEGACY_KEY = "kukumajo:save:v1";
export const LEGACY_PRE_RESET_KEY = "kukumajo:save:v1:pre_reset";
export const KEY_PREFIX = "kukumajo:";
export const DB_NAME = "kukumajo";
export const DB_STORE = "kv";
const SLOT_PREFIX = "kukumajo:slot:v2:";

export const keyOf = (id, part) => `${SLOT_PREFIX}${id}:${part}`;
export const validSlotId = (id) => SLOT_IDS.includes(id);

/* ---------------- バックエンド ---------------- */
/* localStorage（すぐ 書ける）。つかえない 端末でも 落ちない */
export function lsBackend(ls) {
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  return {
    get: (k) => safe(() => ls.getItem(k), null),
    set: (k, v) => safe(() => { ls.setItem(k, v); return true; }, false),
    remove: (k) => safe(() => { ls.removeItem(k); return true; }, false),
    keys: () => safe(() => { const out = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k) out.push(k); } return out; }, []),
  };
}

/* IndexedDB（factory = indexedDB）。つかえなければ null */
export function idbBackend(factory) {
  if (!factory || typeof factory.open !== "function") return null;
  let dbp = null;
  const open = () => (dbp ||= new Promise((resolve, reject) => {
    let req;
    try { req = factory.open(DB_NAME, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(DB_STORE)) req.result.createObjectStore(DB_STORE); };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
  }).catch((e) => { dbp = null; throw e; }));
  const run = (mode, fn) => open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, mode);
    const st = tx.objectStore(DB_STORE);
    let result;
    const r = fn(st);
    if (r) r.onsuccess = () => { result = r.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("abort"));
  }));
  return {
    get: (k) => run("readonly", (s) => s.get(k)).then((v) => (typeof v === "string" ? v : null)),
    put: (k, v) => run("readwrite", (s) => s.put(v, k)),
    del: (k) => run("readwrite", (s) => s.delete(k)),
    keys: () => run("readonly", (s) => s.getAllKeys()).then((a) => a || []),
  };
}

/* ---------------- 中身の かたち ---------------- */
export function normalizeMeta(m) {
  const x = m && typeof m === "object" ? m : {};
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
  return {
    name: typeof x.name === "string" ? x.name : "",
    createdAt: typeof x.createdAt === "string" ? x.createdAt : null,
    lastBackupAt: typeof x.lastBackupAt === "string" && !Number.isNaN(Date.parse(x.lastBackupAt)) ? x.lastBackupAt : null,
    charChanges: n(x.charChanges),          // キャラを かえた かいすう
    charNotified: n(x.charNotified),        // 「かえられるよ」を おしらせ した かいすう
    migratedFrom: typeof x.migratedFrom === "string" ? x.migratedFrom : null,
  };
}

const parseEnv = (s) => {
  if (typeof s !== "string") return null;
  try { const e = JSON.parse(s); return e && e.v === 2 && typeof e.savedAt === "number" && "value" in e ? e : null; } catch (e) { return null; }
};

/* ---------------- ストア ---------------- */
export function createStore({ ls, idb = null, now = () => Date.now(), delay = 120, setTimer = (f, ms) => setTimeout(f, ms) }) {
  const pending = new Map();        // IndexedDB へ まだ 書いて いない もの（key → 文字列）
  let timer = null, flushing = Promise.resolve(), stamp = 0, idbOk = !!idb;
  const nextStamp = () => (stamp = Math.max(now(), stamp + 1));

  const flush = () => {
    timer = null;
    if (!idb || !idbOk || !pending.size) return flushing;
    const batch = [...pending]; pending.clear();
    flushing = flushing.then(() => Promise.all(batch.map(([k, v]) => (v === null ? idb.del(k) : idb.put(k, v))))).catch(() => { idbOk = false; });
    return flushing;
  };
  const schedule = () => { if (!timer && idb && idbOk) timer = setTimer(flush, delay); };

  /* 書く：localStorage は すぐ、IndexedDB は すこし あと（まとめて） */
  function put(key, value) {
    const env = { v: 2, savedAt: nextStamp(), value };
    const s = JSON.stringify(env);
    ls.set(key, s);
    if (idb && idbOk) { pending.set(key, s); schedule(); }
    return env;
  }
  /* 読む：2つの うち あたらしい ほう。ふるい ほうは なおす */
  async function get(key) {
    const a = parseEnv(ls.get(key));
    let sb = null, b = null;
    if (idb && idbOk) {
      if (pending.has(key)) sb = pending.get(key);
      else { try { sb = await idb.get(key); } catch (e) { idbOk = false; } }
      b = parseEnv(sb);
    }
    const best = a && b ? (b.savedAt > a.savedAt ? b : a) : a || b;
    if (!best) return null;
    const s = JSON.stringify(best);
    if (!a || a.savedAt < best.savedAt) ls.set(key, s);
    if (idb && idbOk && (!b || b.savedAt < best.savedAt) && !pending.has(key)) { pending.set(key, s); schedule(); }
    return best;
  }
  function remove(key) {
    ls.remove(key);
    if (idb && idbOk) { pending.set(key, null); schedule(); }
  }

  const api = {
    flush: async () => { if (timer) { clearTimeout(timer); } await flush(); return flushing; },
    get idbWorking() { return !!idb && idbOk; },

    async readData(id) { const e = await get(keyOf(id, "data")); return e ? e.value : null; },
    writeData(id, value) { put(keyOf(id, "data"), value); },
    async readMeta(id) { const e = await get(keyOf(id, "meta")); return e ? normalizeMeta(e.value) : null; },
    writeMeta(id, meta) { put(keyOf(id, "meta"), normalizeMeta(meta)); },
    async updateMeta(id, patch) {
      const cur = (await api.readMeta(id)) || normalizeMeta(null);
      const next = normalizeMeta({ ...cur, ...patch });
      api.writeMeta(id, next);
      return next;
    },
    async readAux(id, part) { const e = await get(keyOf(id, part)); return e ? e.value : null; },
    writeAux(id, part, value) { put(keyOf(id, part), value); },
    removeAux(id, part) { remove(keyOf(id, part)); },

    /* 3スロットの ようす：{ id, meta, data } （なければ meta=null） */
    async readSlots() {
      return Promise.all(SLOT_IDS.map(async (id) => ({ id, meta: await api.readMeta(id), data: await api.readData(id) })));
    },

    /* 以前の セーブを スロット1へ コピー（初回だけ。もとの きろくは のこす） */
    async migrate() {
      const slots = await api.readSlots();
      if (slots.some((s) => s.meta || s.data)) return { migrated: false, reason: "slots-exist" };
      const raw = ls.get(LEGACY_KEY);
      if (raw === null || raw === undefined) return { migrated: false, reason: "no-legacy" };
      let d;
      try { d = JSON.parse(raw); } catch (e) { return { migrated: false, reason: "legacy-broken" }; }
      if (!d || typeof d !== "object" || Array.isArray(d)) return { migrated: false, reason: "legacy-broken" };
      api.writeData(1, d);
      api.writeMeta(1, { name: "", createdAt: new Date(now()).toISOString(), migratedFrom: "v1" });
      const pre = ls.get(LEGACY_PRE_RESET_KEY);
      if (pre) { try { api.writeAux(1, "prereset", JSON.parse(pre)); } catch (e) { /* ignore */ } }
      await api.flush();
      return { migrated: true, reason: "ok" };
    },

    /* 「データを すべて けす」：この 端末の kukumajo: の きろくを ぜんぶ（以前の セーブも） */
    async wipeAll() {
      if (timer) clearTimeout(timer);
      timer = null; pending.clear();
      for (const k of ls.keys()) if (k.startsWith(KEY_PREFIX)) ls.remove(k);
      if (idb) { try { for (const k of await idb.keys()) if (String(k).startsWith(KEY_PREFIX)) await idb.del(k); } catch (e) { /* ignore */ } }
    },
  };
  return api;
}

/* ---------------- 消えにくい 保存の おねがい ---------------- */
/* navigator.storage.persist()。結果：{ supported, persisted } */
export async function requestPersistence(nav = typeof navigator !== "undefined" ? navigator : null) {
  try {
    if (!nav || !nav.storage || typeof nav.storage.persist !== "function") return { supported: false, persisted: false };
    if (typeof nav.storage.persisted === "function" && (await nav.storage.persisted())) return { supported: true, persisted: true };
    return { supported: true, persisted: !!(await nav.storage.persist()) };
  } catch (e) { return { supported: false, persisted: false }; }
}

/* ブラウザの 本物の ストアを つなぐ（アプリ起動時に 1回） */
let shared = null;
export function getStore() {
  if (shared) return shared;
  const ls = lsBackend(typeof localStorage !== "undefined" ? localStorage : { length: 0, getItem() { throw new Error("none"); }, setItem() { throw new Error("none"); }, removeItem() {}, key() { return null; } });
  const idb = idbBackend(typeof indexedDB !== "undefined" ? indexedDB : null);
  shared = createStore({ ls, idb });
  if (typeof window !== "undefined") {
    // タブを とじる ときの ため、まだ 書いて いない ぶんを いそいで 流す（localStorage には もう 書いてある）
    const go = () => { shared.flush(); };
    window.addEventListener("pagehide", go);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") go(); });
  }
  return shared;
}
