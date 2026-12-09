/* =====================================================================
   バックアップコードの 画面（保護者むけ）
   - 入口は おうちの ひと ゲート（2けた × 1けた ＋ 2けたの けいさん）。子どもが まちがえて ひらかない ため
   - コードは スロットごとに だす／もどす。もどす ときは もどし先の スロットを えらび、上書きの かくにんを 出す
   - 「コードを だした」ら スロットごとに 最終バックアップ日を きろく・表示
   - コードは この 画面に 出るだけ。外へは 送らない
   ===================================================================== */
import React, { useEffect, useRef, useState } from "react";
import "./slots.css";
import "./dailyMode.css";
import { Keypad } from "./DailyMode.jsx";
import { makeGate, slotLabel } from "./slotRules.js";
import { issueCode, restoreIntoSlot, undoLast } from "./slotOps.js";
import { SLOT_IDS } from "./saveStore.js";

const fmtDate = (iso) => { if (!iso) return ""; const d = new Date(iso); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };

export function BackupScreen({ store, persistInfo, onClose, onChanged }) {
  const [gate, setGate] = useState(() => makeGate());
  const [input, setInput] = useState("");
  const [gateMsg, setGateMsg] = useState("");
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState([]);
  const [aux, setAux] = useState({});          // { id: { prerestore, prereset } } ひとつ前に もどせるか
  const [issued, setIssued] = useState(null);  // { id, code }
  const [msg, setMsg] = useState(null);        // { ok, text }
  const [code, setCode] = useState("");
  const [dest, setDest] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const reload = async () => {
    const list = await store.readSlots();
    const ax = {};
    for (const id of SLOT_IDS) ax[id] = { prerestore: !!(await store.readAux(id, "prerestore")), prereset: !!(await store.readAux(id, "prereset")) };
    if (alive.current) { setSlots(list); setAux(ax); }
  };
  useEffect(() => { if (open) reload(); }, [open]); // eslint-disable-line

  const onKey = (k) => {
    if (k === "こたえる") {
      if (!input) return;
      if (Number(input) === gate.ans) { setOpen(true); return; }
      setGate(makeGate()); setInput(""); setGateMsg("ちがうみたい。もういちど どうぞ");
      return;
    }
    if (k === "けす") { setInput((v) => v.slice(0, -1)); return; }
    setInput((v) => (v.length >= 4 ? v : v === "0" ? k : v + k));
  };

  const header = <h2 className="kk-h2">📋 バックアップコード <small style={{ fontSize: 13 }}>（保護者の方）</small></h2>;

  if (!open) {
    return (
      <div className="sl-wrap">
        {header}
        <div className="sl-sec sl-gate" role="group" aria-label="保護者の方の かくにん">
          <p>保護者の方の かくにんです。つぎの けいさんの こたえを 入れてください。</p>
          <div className="sl-gate-q" data-gate>{gate.a} × {gate.b} ＋ {gate.c} ＝ <span className="sl-gate-in">{input || "？"}</span></div>
          {gateMsg && <div className="sl-msg sl-msg-ng">{gateMsg}</div>}
          <div style={{ width: "100%" }}><Keypad onKey={onKey} /></div>
        </div>
        <button className="kk-text-btn sl-back" onClick={onClose}>‹ もどる</button>
      </div>
    );
  }

  const doIssue = async (id) => {
    const r = await issueCode(store, id);
    if (!alive.current) return;
    setIssued(r ? { id, code: r.code } : null); setMsg(null);
    reload();
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(issued.code); setMsg({ ok: true, text: "コピーしました。どこかに メモして おいてください。" }); }
    catch (e) { setMsg({ ok: false, text: "コピーできなかったら、上の はこを ながく タップして コピーしてください。" }); }
  };
  const doRestore = async () => {
    const r = await restoreIntoSlot(store, dest, code);
    if (!alive.current) return;
    setConfirm(false);
    if (!r.ok) { setMsg({ ok: false, text: "コードが ただしくないみたい。もう一度 たしかめてください。" }); return; }
    setMsg({ ok: true, text: `スロット${dest}に もどしました。` }); setCode(""); setIssued(null);
    onChanged(dest); reload();
  };
  const doUndo = async (id, part) => {
    const r = await undoLast(store, id, part);
    if (!alive.current) return;
    setMsg(r.ok ? { ok: true, text: `スロット${id}を ひとつ前の ようすに もどしました。` } : { ok: false, text: "もどせる きろくが ありません。" });
    if (r.ok) { onChanged(id); reload(); }
  };

  const filled = slots.filter((s) => s.meta || s.data);
  const destSlot = slots.find((s) => s.id === dest);

  return (
    <div className="sl-wrap">
      {header}

      <section className="sl-sec" aria-label="コードを だす">
        <h3>① コードを だす</h3>
        <p>スロットを えらんで、コードを メモして おいてください。スロットごとに べつの コードです。</p>
        {filled.length === 0 && <p>まだ あそんだ きろくが ありません。</p>}
        {filled.map(({ id, meta, data }) => (
          <div key={id} className="sl-row" data-backup-slot={id}>
            <span className="sl-info">
              <span className="sl-name">{slotLabel(id, meta && meta.name)}</span>
              <span className="sl-meta">スロット{id}・★ <b>{(data && data.stardust) || 0}</b></span>
              <span className="sl-meta" data-last-backup={id}>最終バックアップ：<b>{meta && meta.lastBackupAt ? fmtDate(meta.lastBackupAt) : "まだ ありません"}</b></span>
            </span>
            <button className="sl-btn" onClick={() => doIssue(id)}>コードを だす</button>
          </div>
        ))}
        {issued && (
          <>
            <p>スロット{issued.id}（{slotLabel(issued.id, (slots.find((s) => s.id === issued.id) || {}).meta && slots.find((s) => s.id === issued.id).meta.name)}）の コード：</p>
            <textarea className="sl-code" readOnly value={issued.code} data-code-out onClick={(e) => e.target.select()} />
            <button className="sl-btn sl-btn-sub" onClick={copy}>コードを コピーする</button>
          </>
        )}
      </section>

      <section className="sl-sec" aria-label="コードで もどす">
        <h3>② コードで もどす</h3>
        <p>コードを はりつけて、もどす スロットを えらびます。えらんだ スロットの いまの きろくは コードの ものに かわります。</p>
        <textarea className="sl-code" placeholder="ここに バックアップコードを はりつけてね" value={code} data-code-in onChange={(e) => { setCode(e.target.value); setConfirm(false); }} />
        <div className="sl-choose" role="radiogroup" aria-label="もどす スロット">
          {SLOT_IDS.map((id) => {
            const s = slots.find((x) => x.id === id) || {};
            return (
              <label key={id} className={dest === id ? "sl-on" : ""}>
                <input type="radio" name="dest" checked={dest === id} onChange={() => { setDest(id); setConfirm(false); }} data-dest={id} />
                <span className="sl-info">
                  <span className="sl-name">{s.meta || s.data ? (s.meta && s.meta.name ? `スロット${id}：${s.meta.name}` : `スロット${id}`) : `スロット${id}：からっぽ`}</span>
                  {(s.meta || s.data) && <span className="sl-meta">★ <b>{(s.data && s.data.stardust) || 0}</b></span>}
                </span>
              </label>
            );
          })}
        </div>
        {!confirm && <button className="sl-btn" disabled={!code.trim() || !dest} data-restore onClick={() => setConfirm(true)}>このスロットに もどす…</button>}
        {confirm && destSlot && (
          <div className="sl-confirm" role="alertdialog" aria-label="上書きの かくにん">
            <p><b>スロット{dest}</b>
              {destSlot.meta || destSlot.data ? <>（{slotLabel(dest, destSlot.meta && destSlot.meta.name)}・★{(destSlot.data && destSlot.data.stardust) || 0}）の いまの データは、コードの データに 入れかわります。</> : <> は からっぽです。コードの データを 入れます。</>}
              <br />もどした 直後なら「ひとつ前に もどす」で もとに 戻せます。</p>
            <button className="sl-btn sl-btn-danger" data-restore-ok onClick={doRestore}>上書きして もどす</button>
            <button className="sl-btn sl-btn-sub" onClick={() => setConfirm(false)}>やめる</button>
          </div>
        )}
      </section>

      {SLOT_IDS.some((id) => aux[id] && (aux[id].prerestore || aux[id].prereset)) && (
        <section className="sl-sec" aria-label="ひとつ前に もどす">
          <h3>③ ひとつ前に もどす</h3>
          <p>うっかり 上書きしたり「さいしょから」を おしたときの ために、直前の きろくを ひかえて あります。</p>
          {SLOT_IDS.map((id) => (aux[id] && (aux[id].prerestore || aux[id].prereset)) ? (
            <div key={id} className="sl-row">
              <span className="sl-info"><span className="sl-name">スロット{id}</span></span>
              {aux[id].prerestore && <button className="sl-btn sl-btn-sub" data-undo-restore={id} onClick={() => doUndo(id, "prerestore")}>コードで もどす まえに</button>}
              {aux[id].prereset && <button className="sl-btn sl-btn-sub" data-undo-reset={id} onClick={() => doUndo(id, "prereset")}>「さいしょから」の まえに</button>}
            </div>
          ) : null)}
        </section>
      )}

      {msg && <div className={"sl-msg" + (msg.ok ? "" : " sl-msg-ng")} role="status" data-msg>{msg.text}</div>}

      <section className="sl-sec" aria-label="この 端末の 保存">
        <h3>この 端末の 保存</h3>
        <p>データは この 端末の 中だけに 保存され、クラウドや 外部の サーバーには 送りません。{persistInfo && persistInfo.supported
          ? (persistInfo.persisted ? "ブラウザに「消えにくい 保存」を 認められて います。" : "「消えにくい 保存」は まだ 認められて いません（ブラウザの 判断です）。バックアップコードを おすすめします。")
          : "この ブラウザでは「消えにくい 保存」の 設定が つかえません。バックアップコードを おすすめします。"}</p>
      </section>

      <button className="kk-text-btn sl-back" onClick={onClose}>‹ もどる</button>
    </div>
  );
}
