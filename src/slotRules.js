/* =====================================================================
   スロットまわりの きまり（仮置きの 数も ここに まとめる）— 画面を ふくまない
   ===================================================================== */

/* キャラを かえられる ふしめ：★の るいけい（App の stardust。へらない）。仮置き。
   めやす：まいにち けいさん 1日 ぶんで ★130 ぐらい → 1かいめ ≒ 8日、2かいめ ≒ 3週間 あそんだ ころ */
export const CHAR_CHANGE_AT = [1000, 3000];

/* いま かえられるか（used = もう かえた かいすう） */
export function canChangeChar(stardust, used) {
  const u = Math.max(0, Math.floor(Number(used) || 0));
  return u < CHAR_CHANGE_AT.length && (Number(stardust) || 0) >= CHAR_CHANGE_AT[u];
}
/* つぎの ふしめ（もう ない ときは null） */
export const nextChangeAt = (used) => CHAR_CHANGE_AT[Math.max(0, Math.floor(Number(used) || 0))] ?? null;
/* あと なんかい かえられるか（ふしめを こえた ぶんだけ） */
export function changesLeftNow(stardust, used) {
  const u = Math.max(0, Math.floor(Number(used) || 0));
  return CHAR_CHANGE_AT.filter((at, i) => i >= u && (Number(stardust) || 0) >= at).length;
}
/* おしらせを まだ 出して いないか（notified = おしらせ した かいすう） */
export const needsChangeNotice = (stardust, used, notified) => canChangeChar(stardust, used) && (Number(notified) || 0) <= Math.max(0, Math.floor(Number(used) || 0));

/* ---- スロットの 名前：ひらがな・カタカナ・漢字・英字・数字が つかえる（記号・絵文字・空白は けす）。さいだい 8もじ ---- */
export const NAME_MAX = 8;
export function normalizeName(s) {
  const letters = String(s ?? "").normalize("NFKC").replace(/[^\p{L}\p{N}\p{M}]/gu, "");   // 全角の 英数は 半角に そろう
  return Array.from(letters).slice(0, NAME_MAX).join("");
}
export const slotLabel = (id, name) => (name ? name : `スロット${id}`);

/* ---- おうちの ひと ゲート：子どもには むずかしい けいさん（2けた × 1けた ＋ 2けた） ---- */
export function makeGate(r = Math.random) {
  const a = 21 + Math.floor(r() * 19), b = 3 + Math.floor(r() * 7), c = 11 + Math.floor(r() * 39);
  return { a, b, c, ans: a * b + c };
}
