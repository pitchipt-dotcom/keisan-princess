import test from "node:test";
import assert from "node:assert/strict";
import { solvePresent, makePresentRound, applyPresentRound, normalizePresent, PRESENT_ROUND, STAR_PER_CLEAN } from "../src/present/present.js";
import { normalizeGrade3, applyUnitRound, setUnitInput, markExplored } from "../src/grade3/g3.js";

test("11〜19の 全部の 組み合わせ（81通り）で 途中の式と 答えが 合う", () => {
  let n = 0;
  for (let a = 11; a <= 19; a++) for (let b = 11; b <= 19; b++) {
    const s = solvePresent(a, b);
    assert.equal(s.ua, Number(String(a)[1]));
    assert.equal(s.ub, Number(String(b)[1]));
    assert.equal(s.gathered, a + s.ub);
    assert.equal(b - s.ub, 10);
    assert.equal(s.big, s.gathered * 10);
    assert.equal(s.small, s.ua * s.ub);
    assert.equal(s.total, s.big + s.small);
    assert.equal(s.total, a * b, `${a}×${b}`);
    assert.ok(s.total < 1000);                      // 入力は 3けたまで
    n++;
  }
  assert.equal(n, 81);
});

test("1回は 5問。11〜19で、同じ 組は 出ない", () => {
  for (let i = 0; i < 2000; i++) {
    const set = makePresentRound();
    assert.equal(set.length, PRESENT_ROUND);
    assert.equal(new Set(set.map(({ a, b }) => [a, b].sort().join("x"))).size, PRESENT_ROUND);
    for (const { a, b } of set) for (const v of [a, b]) assert.ok(Number.isInteger(v) && v >= 11 && v <= 19);
  }
});

test("★は まちがえずに できた 問題の 数 × 10", () => {
  const r = applyPresentRound(undefined, [{ clean: true }, { clean: false }, { clean: true }, { clean: true }, { clean: false }]);
  assert.equal(r.stars, 3 * STAR_PER_CLEAN);
  assert.deepEqual(r.present, { rounds: 1, tutorial: true, best: 3 });
  assert.equal(applyPresentRound(r.present, [{ clean: false }]).present.best, 3);
});

test("以前の セーブ・バックアップコードは そのまま 読める。ほかの 3年生の きろくは 変わらない", () => {
  const old = {
    units: { div: { rounds: 3, good: 1, input: false, explored: true, best: 9 }, dec: { rounds: 5, good: 0, input: true, explored: true, best: 10 }, frac: { rounds: 0, good: 0, input: false, explored: false, best: null } },
    daily: { lastDate: "2026-11-20", bestSec: 200, history: [{ date: "2026-11-20", correct: 9 }], notebook: { "6÷2": { level: 1 } } },
  };
  const g = normalizeGrade3(old);
  assert.deepEqual(g.units, old.units);
  assert.deepEqual(g.daily, old.daily);
  assert.deepEqual(g.present, { rounds: 0, tutorial: false, best: null });
  for (const x of [undefined, null, {}, { present: "こわれた" }]) assert.deepEqual(normalizeGrade3(x).present, normalizePresent());
});

test("ほかの 3年生の 単元を 進めても、プレゼントカードの きろくは 消えない", () => {
  const present = { rounds: 2, tutorial: true, best: 4 };
  const g = normalizeGrade3({ present });
  assert.deepEqual(applyUnitRound(g, "div", [{ right: true }]).g3.present, present);
  assert.deepEqual(setUnitInput(g, "dec", true).present, present);
  assert.deepEqual(markExplored(g, "frac").present, present);
});
