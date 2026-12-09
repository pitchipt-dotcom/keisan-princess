/* =====================================================================
   スロットの そうさ（つくる・コードを だす・コードで もどす・ひとつ前に もどす）— 画面を ふくまない
   ===================================================================== */
import { normalizeMeta } from "./saveStore.js";
import { buildSlotCode, parseSlotCode } from "./backupCode.js";
import { earlierFirstPlayed, firstPlayedFromSave } from "./firstPlayed.js";
import { normalizeName } from "./slotRules.js";

/* あたらしい スロット（まだ あそびの きろくは 無い。キャラは あそびはじめに えらぶ） */
export async function createSlot(store, id, name, now = new Date()) {
  const meta = normalizeMeta({ name: normalizeName(name), createdAt: now.toISOString() });
  store.writeMeta(id, meta);
  await store.flush();
  return meta;
}

export async function renameSlot(store, id, name) {
  return store.updateMeta(id, { name: normalizeName(name) });
}

/* コードを だす：できた コードと、スロットに「最終バックアップ日」を きろく */
export async function issueCode(store, id, now = new Date()) {
  const data = await store.readData(id), meta = await store.readMeta(id);
  if (!meta && !data) return null;
  const code = buildSlotCode(data || {}, meta);
  const m = await store.updateMeta(id, { lastBackupAt: now.toISOString() });
  await store.flush();
  return { code, meta: m };
}

/* コードで もどす：えらんだ スロットを コードの きろくで 入れかえる。まえの きろくは prerestore に ひかえる
   返り値：{ ok:true } か { ok:false, reason:"bad-code" } */
export async function restoreIntoSlot(store, id, code, now = new Date()) {
  const parsed = parseSlotCode(code);
  if (!parsed) return { ok: false, reason: "bad-code" };
  const curData = await store.readData(id), curMeta = await store.readMeta(id);
  if (curData || curMeta) store.writeAux(id, "prerestore", { data: curData, meta: curMeta });
  // はじめた日は 上書きしない：いまの きろくと コードの きろくの 古い ほう
  const fp = earlierFirstPlayed(firstPlayedFromSave(curData), firstPlayedFromSave(parsed.data));
  const data = { ...parsed.data };
  if (fp) data.firstPlayedAt = fp;
  store.writeData(id, data);
  const base = curMeta || normalizeMeta({ createdAt: now.toISOString() });
  store.writeMeta(id, { ...base, ...parsed.metaPatch, createdAt: base.createdAt || now.toISOString() });
  await store.flush();
  return { ok: true };
}

/* 「ひとつ前に もどす」：part = "prerestore"（コードで もどす まえ）| "prereset"（さいしょからに する まえ） */
export async function undoLast(store, id, part) {
  const aux = await store.readAux(id, part);
  if (!aux) return { ok: false };
  const curData = await store.readData(id), curMeta = await store.readMeta(id);
  if (part === "prerestore") {
    // いまの きろくを あとに ひかえて、まえの きろくに もどす（もういちど おすと もとに もどる）
    store.writeAux(id, "prerestore", { data: curData, meta: curMeta });
    if (aux.data) store.writeData(id, aux.data);
    if (aux.meta) store.writeMeta(id, aux.meta);
  } else {
    store.writeAux(id, "prereset", curData);
    store.writeData(id, aux);
  }
  await store.flush();
  return { ok: true };
}
