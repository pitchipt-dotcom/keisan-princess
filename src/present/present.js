/* =====================================================================
   プレゼントカード（3年生）— 11〜19 どうしの かけ算の ロジックだけ（画面は PresentCard.jsx）
   例 14 × 17
     1. 右の 一の位 7 を 左へ わたす：14 + 7 = 21（右は 10 に なる）
     2. 21 × 10 = 210
     3. 一の位どうし 4 × 7 = 28 → 210 + 28 = 238
   - ★は ほかの 3年生の 単元と 同じ つけ方：まちがえずに できた もんだい 1つに つき 10
   - セーブは grade3.present = { rounds, tutorial, best }（grade3 ごと バックアップコードに 入る）
   画面や JSX を ふくまないので、node から そのまま テストできる
   ===================================================================== */
export const PRESENT_ROUND = 5;
export const STAR_PER_CLEAN = 10;
export const PRESENT_MIN = 11;
export const PRESENT_MAX = 19;
export const TUTORIAL_PAIR = { a: 14, b: 17 };

/* a … 左の カード、b … 右の カード */
export function solvePresent(a, b) {
  const ua = a - 10, ub = b - 10;
  const gathered = a + ub;                 // 1. 左 ＋ もらった 数
  const big = gathered * 10;               // 2. × 10
  const small = ua * ub;                   // 3. 一の位どうし
  return { a, b, ua, ub, gathered, big, small, total: big + small };
}

export function makePresentRound(r = Math.random) {
  const used = new Set(), out = [];
  const card = () => PRESENT_MIN + Math.floor(r() * (PRESENT_MAX - PRESENT_MIN + 1));
  for (let guard = 0; out.length < PRESENT_ROUND && guard < 500; guard++) {
    const a = card(), b = card();
    const key = a < b ? `${a}x${b}` : `${b}x${a}`;     // 14×17 と 17×14 は 1かいに 1つ
    if (used.has(key)) continue;
    used.add(key); out.push({ a, b });
  }
  return out;
}

export const EMPTY_PRESENT = { rounds: 0, tutorial: false, best: null };
export function normalizePresent(p) {
  const x = p && typeof p === "object" ? p : {};
  return { rounds: Number(x.rounds) || 0, tutorial: !!x.tutorial, best: typeof x.best === "number" ? x.best : null };
}

/* 5問 おわった。results = [{ clean }] */
export function applyPresentRound(present, results) {
  const p = normalizePresent(present);
  const clean = results.filter((x) => x.clean).length;
  return {
    present: { rounds: p.rounds + 1, tutorial: true, best: Math.max(p.best || 0, clean) },
    clean,
    stars: clean * STAR_PER_CLEAN,
  };
}
