/* =====================================================================
   スロット えらびの 画面（起動時に かならず 出す）
   - 3つの スロット。からっぽの スロットは 名前（ひらがな）を いれて はじめる
   - あそびの きろくは スロットごとに ぜんぶ べつ（星・ドラゴン・コーデ・各モード）
   ===================================================================== */
import React, { useState } from "react";
import "./slots.css";
import { ParentNotice } from "./SlotUi.jsx";
import { normalizeName, slotLabel, NAME_MAX } from "./slotRules.js";
import { fmtFirstPlayed } from "./firstPlayed.js";

const CHAR_ART = import.meta.glob("./art/chars/*_idle*.webp", { eager: true, query: "?url", import: "default" });
const CHAR_NAME = { witch: "まじょ", mermaid: "にんぎょ", princess: "プリンセス", gorilla: "ゴリラ" };
const artFor = (id, theme) => CHAR_ART[`./art/chars/${id}_idle${theme === "prince" ? "_prince" : ""}.webp`] || CHAR_ART[`./art/chars/${id}_idle.webp`] || null;

export function SlotSelect({ slots, onEnter, onCreate, onRename, onOpenBackup }) {
  const [panel, setPanel] = useState(null);     // { mode:"create"|"rename", id }
  const [name, setName] = useState("");
  const [composing, setComposing] = useState(false);

  const open = (mode, id, cur = "") => { setPanel({ mode, id }); setName(cur); };
  const submit = () => {
    const n = normalizeName(name);
    if (panel.mode === "create") onCreate(panel.id, n); else onRename(panel.id, n);
    setPanel(null);
  };

  return (
    <div className="sl-wrap">
      <h1 className="kk-logo" style={{ marginBottom: 4 }}>けいさんプリンセス</h1>
      <p className="sl-lead">だれが あそぶ？ スロットを えらんでね</p>

      {panel && (
        <div className="sl-panel" role="group" aria-label={panel.mode === "create" ? "あたらしく はじめる" : "なまえを かえる"}>
          <h3>{panel.mode === "create" ? `スロット${panel.id}：なまえを いれてね` : "なまえを かえる"}</h3>
          <input className="sl-input" type="text" lang="ja" inputMode="text" autoComplete="off" autoCapitalize="none" spellCheck={false}
            value={name} placeholder="なまえ" maxLength={composing ? 40 : NAME_MAX} aria-label="なまえ"
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(e) => { setComposing(false); setName(normalizeName(e.target.value)); }}
            onChange={(e) => setName(composing || e.nativeEvent.isComposing ? e.target.value : normalizeName(e.target.value))}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) submit(); }} />
          <div className="sl-hint">ひらがな・カタカナ・漢字・英字が つかえるよ（{NAME_MAX}もじまで）。あとから かえられるよ</div>
          <button className="kk-big-btn" onClick={submit}>{panel.mode === "create" ? "はじめる ♪" : "これに する"}</button>
          <button className="kk-text-btn" onClick={() => setPanel(null)}>やめる</button>
        </div>
      )}

      <div className="sl-list">
        {slots.map(({ id, meta, data }) => {
          const label = slotLabel(id, meta && meta.name);
          if (!meta && !data) {
            return (
              <button key={id} className="sl-card sl-card-empty" data-slot={id} onClick={() => open("create", id)}>
                <span className="sl-thumb sl-thumb-plus" aria-hidden="true">＋</span>
                <span className="sl-info"><span className="sl-num">スロット{id}</span><span className="sl-name">あたらしく はじめる</span></span>
              </button>
            );
          }
          const ch = data && data.character, art = ch && artFor(ch, data.theme);
          return (
            <div key={id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button className="sl-card" data-slot={id} onClick={() => onEnter(id)}>
                <span className="sl-thumb">{art ? <img src={art} alt="" draggable={false} /> : <span className="sl-thumb-plus" aria-hidden="true">★</span>}</span>
                <span className="sl-info">
                  <span className="sl-num">スロット{id}{ch && CHAR_NAME[ch] ? `・${CHAR_NAME[ch]}` : ""}</span>
                  <span className="sl-name">{label}</span>
                  <span className="sl-meta">★ <b>{(data && data.stardust) || 0}</b>{data && data.firstPlayedAt && fmtFirstPlayed(data.firstPlayedAt) ? `　${fmtFirstPlayed(data.firstPlayedAt)}から` : ""}</span>
                </span>
              </button>
              <button className="sl-edit" data-rename={id} onClick={() => open("rename", id, meta && meta.name)} aria-label={`スロット${id}の なまえを かえる`}>なまえ</button>
            </div>
          );
        })}
      </div>
      <ParentNotice onOpen={onOpenBackup} />
    </div>
  );
}
