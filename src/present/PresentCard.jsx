/* =====================================================================
   プレゼントカード（3年生・れんしゅう）：11〜19 どうしの かけ算を カードで 3ステップ
   ながれ：（はじめて）いっしょに 1問 → れんしゅう 5問 → けっか
   - カードを 2まい めくる → 右の 一の位を 左へ ドラッグ（プレゼント。ゴリラは バナナ）
     → 左の 数 → × 10 → 一の位どうし → たす
   - まちがえても、その ステップから 何回でも やりなおせる。時間制限・ヒントボタンは なし
     （2回 つづけて ちがう ときは、やり方の ことばが 画面に 出る）
   - ごほうびは ★（→ コーデ）だけ。ドラゴンは そだたない
   ===================================================================== */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "../grade3/grade3.css";
import "../dailyMode.css";
import "./present.css";
import { Keypad } from "../DailyMode.jsx";
import { G3Footer } from "../grade3/Footer.jsx";
import { normalizeGrade3 } from "../grade3/g3.js";
import { PRESENT_ROUND, TUTORIAL_PAIR, solvePresent, makePresentRound, applyPresentRound } from "./present.js";

const TITLE = "🎁 プレゼントカード";
const STEP_OF = { give: 1, add: 1, tens: 2, ones: 3, sum: 3, done: 4 };
const STEPS = ["プレゼント", "大きい かけ算", "のこりを たす"];
const calm = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* from（もとの 数）の ところから、いまの 場所へ とんでくる */
function Fly({ from, className = "", children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current, src = from && from.current;
    if (!el || !src || !el.animate || calm()) return undefined;
    const s = src.getBoundingClientRect(), d = el.getBoundingClientRect();
    const dx = s.left + s.width / 2 - (d.left + d.width / 2), dy = s.top + s.height / 2 - (d.top + d.height / 2);
    const anim = el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(1.25)` }, { transform: "none" }], { duration: 750, easing: "ease-in-out" });
    return () => anim.cancel();
  }, [from]);
  return <span ref={ref} className={"pc-fly " + className}>{children}</span>;
}

function Gift({ n, banana }) {
  return banana
    ? <span className="pc-gift pc-gift-banana"><i role="img" aria-label="バナナ">🍌</i><b>{n}</b></span>
    : <span className="pc-gift pc-gift-box"><span className="pc-bow" aria-hidden="true" /><b>{n}</b></span>;
}

/* 1問。onDone({ clean })：まちがえずに できたら clean */
function PresentProblem({ a, b, tutorial, me, friend, banana, sfx, nextLabel, onDone }) {
  const s = solvePresent(a, b);
  const thing = banana ? "バナナ" : "プレゼント";
  const [flipped, setFlipped] = useState([false, false]);
  const [phase, setPhase] = useState("flip");        // flip | give | add | tens | ones | sum | done
  const [input, setInput] = useState("");
  const [solved, setSolved] = useState(false);       // いまの ステップが できて、つぎへ うつる まえ
  const [miss, setMiss] = useState(0);               // いまの ステップで まちがえた 回数
  const [clean, setClean] = useState(true);
  const [drag, setDrag] = useState(null);            // { dx, dy, fly }
  const [dropMiss, setDropMiss] = useState(false);
  const timers = useRef([]);
  const grab = useRef(null);
  const leftRef = useRef(null), giftRef = useRef(null);
  const onesA = useRef(null), onesB = useRef(null), gatheredRef = useRef(null), bigRef = useRef(null), smallRef = useRef(null);

  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  // ステップが かわったら、こたえる ところが 見える ように
  const workRef = useRef(null);
  useEffect(() => {
    if (phase === "flip" || phase === "give" || !workRef.current) return;
    workRef.current.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
  }, [phase]);

  const flip = (i) => {
    if (phase !== "flip" || flipped[i]) return;
    sfx.tap();
    const next = flipped.map((f, j) => f || j === i);
    setFlipped(next);
    if (next[0] && next[1]) later(() => setPhase("give"), 500);
  };

  /* ---- プレゼントを わたす（ドラッグ） ---- */
  const give = () => {
    sfx.tap(); setDropMiss(false);
    const g = giftRef.current.getBoundingClientRect(), l = leftRef.current.getBoundingClientRect();
    const cur = drag || { dx: 0, dy: 0 };
    // いまの 場所から 左の カードの まん中（すこし 下）へ
    setDrag({ fly: true, dx: cur.dx + (l.left + l.width / 2) - (g.left + g.width / 2), dy: cur.dy + (l.top + l.height * 0.72) - (g.top + g.height / 2) });
    later(() => { sfx.correct(); setDrag(null); setPhase("add"); }, calm() ? 50 : 650);
  };
  const onDown = (e) => {
    if (phase !== "give" || (drag && drag.fly)) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    grab.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    setDrag({ dx: 0, dy: 0 }); setDropMiss(false);
  };
  const onMove = (e) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    setDrag({ dx: e.clientX - g.x, dy: e.clientY - g.y });
  };
  const onUp = (e) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    grab.current = null;
    const l = leftRef.current.getBoundingClientRect(), pad = 28;
    // 左の カード（と その下の キャラ）の まわりは ひろめに うけとる
    if (e.clientX >= l.left - pad && e.clientX <= l.right + pad && e.clientY >= l.top - pad && e.clientY <= l.bottom + pad) { give(); return; }
    setDrag(null); setDropMiss(true);
  };
  const onCancel = () => { grab.current = null; setDrag(null); };

  /* ---- 数字で こたえる ---- */
  const ANSWER = { add: s.gathered, tens: s.big, ones: s.small, sum: s.total };
  const AFTER = { add: "tens", tens: "ones", ones: "sum", sum: "done" };
  const asking = phase in ANSWER;
  const onKey = (k) => {
    if (!asking || solved) return;
    if (k === "こたえる") {
      if (!input) return;
      if (Number(input) === ANSWER[phase]) {
        sfx.correct(); setSolved(true);
        later(() => { setPhase(AFTER[phase]); setInput(""); setSolved(false); setMiss(0); }, 900);
      } else { sfx.wrong(); setMiss((m) => m + 1); setClean(false); setInput(""); }
      return;
    }
    sfx.tap();
    if (k === "けす") { setInput((v) => v.slice(0, -1)); return; }
    setInput((v) => (v.length >= 3 ? v : v === "0" ? k : v + k));
  };

  const A = <span className="pc-da">{s.ua}</span>, B = <span className="pc-db">{s.ub}</span>;
  const box = <span className={"pc-ans" + (input || solved ? "" : " pc-ans-empty") + (solved ? " pc-ans-ok" : "")}>{solved ? ANSWER[phase] : input || "？"}</span>;
  const given = STEP_OF[phase] > 1 || phase === "add";
  const gathered = STEP_OF[phase] > 1;
  const step = STEP_OF[phase] || 0;

  // たての みじかい 画面では 上の しきが 見えなく なる ことが あるので、こたえる ところにも もとの しきを 出す
  const ORIGIN = <span className="pc-origin">1{A}×1{B}</span>;

  const GUIDE = {
    flip: "カードを 2まい めくろう",
    give: <>右の カードの {B} を、左の カードへ はこぼう</>,
    add: <>左の カードは いくつに なった？</>,
    tens: <>左 {s.gathered} と 右 10 を かけよう</>,
    ones: <>もとの しき {ORIGIN} の 一の位どうしを かけよう</>,
    sum: <>{ORIGIN} の しあげ。2つを たそう</>,
    done: <>できた！ {a} × {b} ＝ {s.total}</>,
  };
  const TEACH = {
    flip: "いっしょに 1問 やってみよう！ まず 2まいの カードを タップしてね。",
    give: `${thing}の 数字を ゆびで おさえて、そのまま 左へ うごかすよ。`,
    add: `${a} が ${s.ub} もらったよ。${a} ＋ ${s.ub} を こたえてね。右の カードは ${s.ub} を わたして 10 に なったよ。`,
    tens: "10を かける 計算は かんたん！ 大きい ところが これで 出るよ。",
    ones: "色の ついた 数字は、はじめの カードの 一の位だよ。",
    sum: "大きい かけ算の こたえに、のこりを たすと できあがり！",
    done: "この 3つの じゅんばんで、11〜19の かけ算が とけるよ。",
  };
  const AGAIN = {
    add: `${a} から ${s.ub}こ ぶん、数を すすめて みよう。`,
    tens: `${s.gathered} が 10こ ぶん。うしろに 0 が 1つ つくよ。`,
    ones: `九九の ${s.ua} の だんを 思い出そう。`,
    sum: "一の位から じゅんに たして みよう。",
  };

  const card = (i, ref, body) => (
    <button ref={ref} className={"pc-card" + (flipped[i] ? " pc-card-open" : " pc-card-back")} onClick={() => flip(i)} disabled={flipped[i]}
      aria-label={flipped[i] ? undefined : (i ? "右の カードを めくる" : "左の カードを めくる")} data-card={i ? "right" : "left"}>
      {flipped[i] ? body : <span className="pc-back-mark" aria-hidden="true">★</span>}
    </button>
  );

  return (
    <div className="pc-cols">
      <div className="pc-board">
        <div className={"pc-formula" + (phase === "ones" ? " pc-formula-look" : "")}>
          {phase === "flip" ? <span className="pc-formula-wait">？ × ？</span>
            : <>1<span className="pc-da" ref={onesA}>{s.ua}</span> × 1<span className="pc-db" ref={onesB}>{s.ub}</span>{phase === "done" && <> ＝ <b>{s.total}</b></>}</>}
        </div>
        <ol className="pc-steps">
          {STEPS.map((t, i) => <li key={t} className={step === i + 1 ? "pc-step-now" : step > i + 1 ? "pc-step-done" : ""}>{"①②③"[i]} {i === 0 ? thing : t}</li>)}
        </ol>
        <div className="pc-table">
          <div className="pc-seat" ref={leftRef}>
            {/* めくる まえは leftRef を そのまま 場所の めやすに する */}
            {card(0, null, gathered
              ? <span className="pc-num" ref={gatheredRef}>{s.gathered}</span>
              : <><span className="pc-num">{a}</span>{given && <span className="pc-got">＋<Gift n={s.ub} banana={banana} /></span>}</>)}
            <div className="pc-chara">{me(phase === "done" || (phase === "add") ? "happy" : "idle")}</div>
          </div>
          <div className="pc-seat">
            {card(1, null, given
              ? <span className="pc-num">10</span>
              : <span className="pc-num">1{phase === "give" ? <span className="pc-slot">
                <button ref={giftRef} className={"pc-handle" + (drag ? (drag.fly ? " pc-handle-fly" : " pc-handle-drag") : "")}
                  style={drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
                  onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
                  onClick={(e) => { if (e.detail === 0 && !drag) give(); }} aria-label={`${s.ub}の ${thing}を 左へ わたす`}>
                  <Gift n={s.ub} banana={banana} />
                </button>
              </span> : <span className="pc-db">{s.ub}</span>}</span>)}
            <div className="pc-chara">{friend(phase === "add" ? "happy" : "idle")}</div>
          </div>
        </div>
      </div>

      <div className="pc-work" ref={workRef}>
        {tutorial && <div className="pc-teach">{TEACH[phase]}</div>}
        <div className="pc-guide" aria-live="polite">{GUIDE[phase]}</div>
        {phase === "give" && dropMiss && <div className="dm-msg dm-msg-ng">そのまま 左の カードまで はこんでね</div>}

        {step > 1 && (
          <ul className="pc-log">
            <li>① {a} ＋ {s.ub} ＝ <b>{s.gathered}</b></li>
            {(phase === "ones" || phase === "sum" || phase === "done") && <li>② {s.gathered} × 10 ＝ <b ref={bigRef}>{s.big}</b></li>}
            {(phase === "sum" || phase === "done") && <li>③ {A} × {B} ＝ <b ref={smallRef}>{s.small}</b></li>}
            {phase === "done" && <li>③ {s.big} ＋ {s.small} ＝ <b>{s.total}</b></li>}
          </ul>
        )}

        {asking && (
          <div className="pc-eq" data-step={phase}>
            {phase === "add" && <>{a} ＋ <span className="pc-db">{s.ub}</span></>}
            {phase === "tens" && <><Fly from={gatheredRef}>{s.gathered}</Fly> × 10</>}
            {phase === "ones" && <><Fly from={onesA} className="pc-da">{s.ua}</Fly> × <Fly from={onesB} className="pc-db">{s.ub}</Fly></>}
            {phase === "sum" && <><Fly from={bigRef}>{s.big}</Fly> ＋ <Fly from={smallRef}>{s.small}</Fly></>}
            {" ＝ "}{box}
          </div>
        )}
        {asking && solved && <div className="dm-msg dm-msg-ok">せいかい！✨</div>}
        {asking && !solved && miss > 0 && (
          <div className="dm-msg dm-msg-ng">おしい！ もういちど やってみよう{miss > 1 && <small className="pc-again">{AGAIN[phase]}</small>}</div>
        )}
        {asking && <Keypad onKey={onKey} />}
        {phase === "done" && (
          <>
            <div className="dm-msg dm-msg-ok">{clean ? "ぜんぶ 一回で できたね！✨" : "さいごまで できたね！✨"}</div>
            <button className="kk-big-btn" onClick={() => { sfx.tap(); onDone({ clean }); }}>{nextLabel}</button>
          </>
        )}
      </div>
    </div>
  );
}

export function PresentCard({ grade3, character, friend, banana, sfx, onSave, onComplete, onExit }) {
  const g = normalizeGrade3(grade3), p = g.present;
  const [stage, setStage] = useState(p.tutorial ? "intro" : "tutorial");   // intro | tutorial | play | done
  const [set, setSet] = useState([]);
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState([]);
  const [summary, setSummary] = useState(null);
  const [run, setRun] = useState(0);                      // もういちど の ときに 画面を 作りなおす
  useEffect(() => { if (typeof window !== "undefined") window.scrollTo(0, 0); }, [idx, stage]);

  const start = () => {
    const qs = makePresentRound();
    if (import.meta.env.DEV) window.__presentSet = qs;      // ブラウザ テスト用（本番には 入らない）
    setSet(qs); setIdx(0); setResults([]); setSummary(null); setRun((n) => n + 1); setStage("play");
  };
  const finishTutorial = () => {
    if (!p.tutorial) onSave({ ...g, present: { ...p, tutorial: true } });
    start();
  };
  const finish = (res) => {
    const r = applyPresentRound(p, res);
    onComplete({ ...g, present: r.present }, r.stars);
    setSummary({ clean: r.clean, stars: r.stars });
    setStage("done");
  };
  const me = (mood) => character(mood, 64, false);
  const pal = (mood) => friend(mood, 64);

  if (stage === "intro") {
    return (
      <div className="dm-wrap g3-scope">
        <div className="dm-chara">{character("idle")}</div>
        <h2 className="kk-h2 g3-title">{TITLE}</h2>
        <div className="dm-card">
          <div className="dm-intro-line">11〜19の かけ算を カードで れんしゅう。<br />もんだいは <b>{PRESENT_ROUND}問</b>。じかんは 気にしなくて いいよ。</div>
        </div>
        <button className="kk-big-btn" onClick={() => { sfx.tap(); start(); }}>れんしゅう ♪</button>
        <button className="g3-sub-btn" onClick={() => { sfx.tap(); setStage("tutorial"); }}>やりかたを 見る</button>
        <G3Footer onBack={onExit} />
      </div>
    );
  }

  if (stage === "done" && summary) {
    const perfect = summary.clean === PRESENT_ROUND;
    return (
      <div className="dm-wrap g3-scope">
        <div className="dm-chara">{character(perfect ? "happy" : "idle")}</div>
        <h2 className="kk-h2">{perfect ? "ぜんぶ 一回で できた！🎉" : `${PRESENT_ROUND}問 おしまい！`}</h2>
        <div className="dm-card">
          <div className="dm-intro-line">一回で できた もんだい</div>
          <div className="dm-score"><b>{summary.clean}</b> / {PRESENT_ROUND} 問</div>
          <div className="dm-comment">
            {perfect ? "3つの じゅんばんが しっかり 身についたね！すごい！"
              : "まちがえても やりなおして、さいごまで とけたね。よく がんばったね！"}
          </div>
          {summary.stars > 0 && <div className="dm-stars">星のかけら ★{summary.stars} ゲット！</div>}
        </div>
        <button className="kk-big-btn" onClick={() => { sfx.tap(); start(); }}>もういちど ♪</button>
        <G3Footer onBack={onExit} />
      </div>
    );
  }

  const tutorial = stage === "tutorial";
  const q = tutorial ? TUTORIAL_PAIR : set[idx];
  if (!q) return null;
  const last = idx + 1 >= set.length;
  return (
    <div className="dm-wrap g3-scope pc-scope">
      <div className="dm-top">
        <span className="dm-count">{tutorial ? "やりかた" : `${idx + 1} / ${set.length}`}</span>
        <span className="g3-unit-tag">{TITLE}</span>
      </div>
      {!tutorial && <div className="dm-progress"><div className="dm-progress-fill" style={{ width: (idx / set.length) * 100 + "%" }} /></div>}
      <PresentProblem key={tutorial ? "tutorial" : `${run}-${idx}`} a={q.a} b={q.b} tutorial={tutorial} me={me} friend={pal} banana={banana} sfx={sfx}
        nextLabel={tutorial ? "れんしゅうを はじめる →" : last ? "けっかを 見る →" : "つぎの カードへ →"}
        onDone={(r) => {
          if (tutorial) { finishTutorial(); return; }
          const res = [...results, r];
          setResults(res);
          if (last) finish(res); else setIdx(idx + 1);
        }} />
      <G3Footer onBack={onExit}>
        {tutorial && p.tutorial && <button className="g3-sub-btn" onClick={() => { sfx.tap(); start(); }}>とばして れんしゅうへ →</button>}
      </G3Footer>
    </div>
  );
}
