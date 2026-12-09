/* =====================================================================
   バックアップコード（スロット単位）— 画面を ふくまない
   - かたちは 今までの コードと おなじ：base64(JSON)。1スロット ぶんの あそびの きろく ぜんぶ ＋ スロットの 名前など
     → 以前の コード（スロットの 情報が ない）も そのまま 読める。新しい コードを 古い アプリが 読んでも、よぶん な キーは むしされる
   - 外へは 送らない。コードを 書き出す・貼る のは おうちの ひと
   ===================================================================== */
import { normalizeMeta } from "./saveStore.js";

export function encodeCode(obj) {
  try { return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))); } catch (e) { return ""; }
}
export function decodeCode(code) {
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(String(code).replace(/\s+/g, "")))));
    return d && typeof d === "object" && !Array.isArray(d) ? d : null;
  } catch (e) { return null; }
}

/* あそびの きろくらしい か（{} や ぜんぜん ちがう JSON で スロットを つぶさない ため） */
export function looksLikeSave(d) {
  if (!d || typeof d !== "object") return false;
  return typeof d.stardust === "number" || (d.collection && typeof d.collection === "object") || (d.daily && typeof d.daily === "object")
    || typeof d.character === "string" || (d.grade3 && typeof d.grade3 === "object");
}

/* スロットの きろく ＋ meta から コードを つくる */
export function buildSlotCode(data, meta) {
  const m = normalizeMeta(meta);
  return encodeCode({ ...(data || {}), slotName: m.name, charChanges: m.charChanges, charNotified: m.charNotified });
}

/* コード → { data, metaPatch }。data は あそびの きろく（スロット専用の キーは はずす）、metaPatch は meta に かさねる 値 */
export function parseSlotCode(code) {
  const d = decodeCode(code);
  if (!looksLikeSave(d)) return null;
  const { slotName, charChanges, charNotified, ...data } = d;
  const metaPatch = { charChanges: Number(charChanges) || 0, charNotified: Number(charNotified) || 0 };
  if (typeof slotName === "string" && slotName) metaPatch.name = slotName;
  return { data, metaPatch };
}
