/* スロットまわりの 小さな 部品（Root と App の りょうほうで つかう） */
import React from "react";
import "./slots.css";

/* メニュー画面の いちばん 下に ずっと 出す、おうちの ひと むけの ひかえめな 案内。子どもの あそびの じゃまを しない 小ささ */
export function ParentNotice({ onOpen }) {
  return (
    <aside className="sl-notice" aria-label="保護者の方へ">
      <p>保護者の方へ：データはこの端末に自動で保存されています。端末やブラウザのデータを消すと失われることがあります。バックアップコードの発行をおすすめします。</p>
      <button className="sl-notice-btn" onClick={onOpen}>バックアップコード（保護者の方）</button>
    </aside>
  );
}
