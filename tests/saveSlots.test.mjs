import test from "node:test";
import assert from "node:assert/strict";
import { createStore, lsBackend, LEGACY_KEY, LEGACY_PRE_RESET_KEY, keyOf, SLOT_IDS } from "../src/saveStore.js";
import { CHAR_CHANGE_AT, canChangeChar, changesLeftNow, needsChangeNotice, normalizeName, makeGate } from "../src/slotRules.js";
import { encodeCode, decodeCode } from "../src/backupCode.js";
import { createSlot, issueCode, restoreIntoSlot, undoLast, renameSlot } from "../src/slotOps.js";

/* 本物の localStorage / IndexedDB の かわり（めいぼ 通りの うごき） */
const fakeLs = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
};
const fakeIdb = () => {
  const m = new Map();
  const o = { map: m, broken: false, async get(k) { if (o.broken) throw new Error("idb"); return m.has(k) ? m.get(k) : null; }, async put(k, v) { if (o.broken) throw new Error("idb"); m.set(k, v); }, async del(k) { if (o.broken) throw new Error("idb"); m.delete(k); }, async keys() { return [...m.keys()]; } };
  return o;
};
const mk = (lsInit, idb = fakeIdb()) => { const ls = fakeLs(lsInit); let t = 1000; return { ls, idb, store: createStore({ ls: lsBackend(ls), idb, now: () => ++t, setTimer: () => 0 }) }; };

const OLD_SAVE = { stardust: 340, collection: { witch: { ribbon: 1 } }, mastery: { "3x4": 2 }, stats: { correct: 50, total: 60, best: 9, shines: 1 }, equipped: { witch: { head: "ribbon" } }, character: "witch",
  daily: { lastDate: "2026-11-28", streakDays: 4, history: [{ date: "2026-11-28", correct: 9, total: 10 }], dragon: { element: "fire", points: 12 } }, grade3: { units: {}, daily: {}, present: { rounds: 1, tutorial: true, best: 4 } }, theme: "princess", firstPlayedAt: "2026-10-01T00:00:00.000Z" };

test("初回：以前の セーブが スロット1へ コピーされ、もとの きろくは のこる。2回目は なにも しない", async () => {
  const { ls, store } = mk({ [LEGACY_KEY]: JSON.stringify(OLD_SAVE), [LEGACY_PRE_RESET_KEY]: JSON.stringify({ stardust: 9 }) });
  const before = ls.getItem(LEGACY_KEY);
  assert.deepEqual(await store.migrate(), { migrated: true, reason: "ok" });
  assert.deepEqual(await store.readData(1), OLD_SAVE);
  assert.equal((await store.readMeta(1)).migratedFrom, "v1");
  assert.deepEqual(await store.readAux(1, "prereset"), { stardust: 9 });
  assert.equal(await store.readData(2), null); assert.equal(await store.readMeta(3), null);
  assert.equal(ls.getItem(LEGACY_KEY), before, "もとの セーブは そのまま");
  assert.equal(ls.getItem(LEGACY_PRE_RESET_KEY) !== null, true);
  // スロット1で あそんだ あと、もう一度 起動しても 上書きしない
  store.writeData(1, { ...OLD_SAVE, stardust: 999 });
  assert.deepEqual(await store.migrate(), { migrated: false, reason: "slots-exist" });
  assert.equal((await store.readData(1)).stardust, 999);
});

test("以前の セーブが 無い／こわれている とき：移行しない（こわれた ものは のこす）", async () => {
  assert.equal((await mk({}).store.migrate()).reason, "no-legacy");
  const { ls, store } = mk({ [LEGACY_KEY]: "{こわれた" });
  assert.equal((await store.migrate()).reason, "legacy-broken");
  assert.equal(ls.getItem(LEGACY_KEY), "{こわれた");
  assert.equal(await store.readData(1), null);
});

test("スロット間で データが 混ざらない（data・meta・控え）", async () => {
  const { store } = mk({});
  for (const id of SLOT_IDS) { await createSlot(store, id, "あいうえおか".slice(0, id)); store.writeData(id, { stardust: id * 100, collection: { c: id }, daily: { n: id } }); store.writeAux(id, "prereset", { stardust: -id }); }
  for (const id of SLOT_IDS) {
    assert.deepEqual(await store.readData(id), { stardust: id * 100, collection: { c: id }, daily: { n: id } });
    assert.equal((await store.readMeta(id)).name, "あいうえおか".slice(0, id));
    assert.deepEqual(await store.readAux(id, "prereset"), { stardust: -id });
  }
  store.writeData(2, { stardust: 1 });
  assert.equal((await store.readData(1)).stardust, 100); assert.equal((await store.readData(3)).stardust, 300);
});

test("IndexedDB にも 書く／どちらかが きえても もう かたほうから もどる／あたらしい ほうが かつ", async () => {
  const { ls, idb, store } = mk({});
  store.writeData(1, { stardust: 5 });
  await store.flush();
  assert.ok(idb.map.has(keyOf(1, "data")), "IndexedDB に 書いた");
  // localStorage だけ きえた（ブラウザの そうじ など）
  ls.map.clear();
  assert.deepEqual(await store.readData(1), { stardust: 5 });
  assert.ok(ls.map.has(keyOf(1, "data")), "localStorage を なおした");
  // IndexedDB だけ きえた
  idb.map.clear();
  assert.deepEqual(await store.readData(1), { stardust: 5 });
  await store.flush();
  assert.ok(idb.map.has(keyOf(1, "data")), "IndexedDB を なおした");
  // どちらかが ふるい とき
  const stale = ls.getItem(keyOf(1, "data"));
  store.writeData(1, { stardust: 6 }); await store.flush();
  ls.setItem(keyOf(1, "data"), stale);
  assert.equal((await store.readData(1)).stardust, 6);
  idb.map.set(keyOf(1, "data"), stale);
  ls.setItem(keyOf(1, "data"), JSON.stringify({ v: 2, savedAt: 9e12, value: { stardust: 7 } }));
  assert.equal((await store.readData(1)).stardust, 7);
});

test("IndexedDB が つかえなくても（こわれた・入っていない）localStorage だけで うごく", async () => {
  const bad = mk({}); bad.idb.broken = true;
  bad.store.writeData(1, { stardust: 3 }); await bad.store.flush();
  assert.equal((await bad.store.readData(1)).stardust, 3);
  const none = createStore({ ls: lsBackend(fakeLs()), idb: null });
  none.writeData(2, { stardust: 4 });
  assert.equal((await none.readData(2)).stardust, 4);
  // localStorage が 書けない（いっぱい）ときも、IndexedDB から よめる
  const full = mk({}); full.ls.setItem = () => { throw new Error("quota"); };
  full.store.writeData(1, { stardust: 8 }); await full.store.flush();
  assert.equal((await full.store.readData(1)).stardust, 8);
});

test("データを すべて けす：以前の セーブも 控えも IndexedDB も けす。ほかの アプリの キーは のこす", async () => {
  const { ls, idb, store } = mk({ [LEGACY_KEY]: JSON.stringify(OLD_SAVE), "other:key": "1" });
  await store.migrate(); store.writeAux(2, "prereset", { a: 1 }); await store.flush();
  await store.wipeAll();
  assert.deepEqual([...ls.map.keys()], ["other:key"]);
  assert.equal(idb.map.size, 0);
  assert.deepEqual((await store.readSlots()).map((s) => [s.meta, s.data]), [[null, null], [null, null], [null, null]]);
});

test("キャラ変更の ふしめ：★の るいけいで 1かい、さらに すすむと もう1かい", () => {
  assert.deepEqual(CHAR_CHANGE_AT, [1000, 3000]);
  assert.equal(canChangeChar(999, 0), false); assert.equal(canChangeChar(1000, 0), true);
  assert.equal(canChangeChar(2999, 1), false); assert.equal(canChangeChar(3000, 1), true);
  assert.equal(canChangeChar(99999, 2), false, "2かい かえたら もう なし");
  assert.equal(changesLeftNow(500, 0), 0); assert.equal(changesLeftNow(1500, 0), 1); assert.equal(changesLeftNow(5000, 0), 2); assert.equal(changesLeftNow(5000, 1), 1); assert.equal(changesLeftNow(5000, 2), 0);
  assert.equal(needsChangeNotice(1000, 0, 0), true); assert.equal(needsChangeNotice(1000, 0, 1), false);
  assert.equal(needsChangeNotice(3000, 1, 1), true); assert.equal(needsChangeNotice(3000, 1, 2), false);
});

test("名前：ひらがな・カタカナ・漢字・英字・数字が つかえる。記号・空白・絵文字は けす。8もじまで", () => {
  assert.equal(normalizeName("ゆうき"), "ゆうき");
  assert.equal(normalizeName("ユウキ"), "ユウキ");
  assert.equal(normalizeName("優希"), "優希");
  assert.equal(normalizeName("Yuki"), "Yuki");
  assert.equal(normalizeName("ｙｕｋｉ１２"), "yuki12", "全角の 英数は 半角に");
  assert.equal(normalizeName(" ゆう き！😀✦-_ "), "ゆうき");
  assert.equal(normalizeName("らーめんだいすきだよ"), "らーめんだいすき");
  assert.equal(normalizeName(undefined), "");
});

test("おうちの ひと ゲート：こたえが 計算と 合い、子どもには むずかしい", () => {
  for (let i = 0; i < 500; i++) { const g = makeGate(); assert.equal(g.ans, g.a * g.b + g.c); assert.ok(g.a >= 21 && g.a <= 39 && g.b >= 3 && g.b <= 9 && g.ans < 1000); }
});

test("コード：スロットごとに だして、べつの スロット／べつの 端末で もどせる。最終バックアップ日が のこる", async () => {
  const A = mk({});
  await createSlot(A.store, 1, "ゆうき"); A.store.writeData(1, OLD_SAVE); await A.store.updateMeta(1, { charChanges: 1, charNotified: 1 });
  await createSlot(A.store, 2, "さくら"); A.store.writeData(2, { ...OLD_SAVE, stardust: 7, character: "mermaid" });
  const r = await issueCode(A.store, 1, new Date("2026-12-09T03:00:00Z"));
  assert.equal(r.meta.lastBackupAt, "2026-12-09T03:00:00.000Z");
  assert.equal((await A.store.readMeta(1)).lastBackupAt, "2026-12-09T03:00:00.000Z");
  assert.equal((await A.store.readMeta(2)).lastBackupAt, null, "ほかの スロットは かわらない");
  // べつの スロットへ
  assert.deepEqual(await restoreIntoSlot(A.store, 3, r.code), { ok: true });
  const d3 = await A.store.readData(3);
  assert.deepEqual({ ...d3 }, OLD_SAVE);
  assert.equal((await A.store.readMeta(3)).name, "ゆうき"); assert.equal((await A.store.readMeta(3)).charChanges, 1);
  assert.equal((await A.store.readData(2)).stardust, 7, "ほかは そのまま");
  // べつの 端末（べつの ストア）へ
  const B = mk({});
  await restoreIntoSlot(B.store, 2, r.code);
  assert.deepEqual(await B.store.readData(2), OLD_SAVE);
  assert.equal(await B.store.readData(1), null);
});

test("コードで 上書き：まえの きろくを ひかえて、ひとつ前に もどせる。こわれた コードは なにも かえない", async () => {
  const { store } = mk({});
  await createSlot(store, 1, "あ"); store.writeData(1, { stardust: 111, character: "witch" });
  const code = encodeCode({ stardust: 222, character: "mermaid" });
  assert.deepEqual(await restoreIntoSlot(store, 1, "これはコードではない"), { ok: false, reason: "bad-code" });
  assert.deepEqual(await restoreIntoSlot(store, 1, encodeCode({ foo: 1 })), { ok: false, reason: "bad-code" });
  assert.equal((await store.readData(1)).stardust, 111);
  await restoreIntoSlot(store, 1, code);
  assert.equal((await store.readData(1)).stardust, 222);
  assert.equal((await store.readMeta(1)).name, "あ", "コードに 名前が 無ければ 名前は のこす");
  assert.equal((await undoLast(store, 1, "prerestore")).ok, true);
  assert.equal((await store.readData(1)).stardust, 111);
  assert.equal((await undoLast(store, 1, "prerestore")).ok, true, "もう一度 おすと もとに もどる");
  assert.equal((await store.readData(1)).stardust, 222);
});

test("以前の アプリの コード（スロット情報なし）も 読める。はじめた日は 古い ほうを のこす", async () => {
  const { store } = mk({});
  await createSlot(store, 2, "ゆ"); store.writeData(2, { stardust: 1, firstPlayedAt: "2026-09-01T00:00:00.000Z" });
  const oldCode = Buffer.from(JSON.stringify(OLD_SAVE), "utf8").toString("base64");   // いまの アプリが 出して いた 形
  assert.deepEqual(decodeCode(oldCode), OLD_SAVE);
  await restoreIntoSlot(store, 2, oldCode);
  const d = await store.readData(2);
  assert.equal(d.firstPlayedAt, "2026-09-01T00:00:00.000Z");
  assert.equal(d.stardust, 340); assert.deepEqual(d.grade3, OLD_SAVE.grade3);
  const m = await store.readMeta(2); assert.equal(m.name, "ゆ"); assert.equal(m.charChanges, 0);
});

test("名前を かえる", async () => {
  const { store } = mk({});
  await createSlot(store, 1, "ユウキ"); assert.equal((await store.readMeta(1)).name, "ユウキ");
  await renameSlot(store, 1, "さくら"); assert.equal((await store.readMeta(1)).name, "さくら");
});
