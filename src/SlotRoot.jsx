/* =====================================================================
   いちばん 外がわ：起動 → （初回は 以前の セーブを スロット1へ コピー）→ スロット えらび → あそぶ（App）
   - バックアップコードの 画面は ここで 開く（スロットえらびからも、あそびの メニューからも）
   - 保存は あそびの 中で 変更の たびに じどうで（App の persist → saveStore）
   ===================================================================== */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import App, { Style } from "./App.jsx";
import { getStore, requestPersistence } from "./saveStore.js";
import { SlotSelect } from "./SlotSelect.jsx";
import { BackupScreen } from "./BackupScreen.jsx";
import { createSlot, renameSlot } from "./slotOps.js";
import { setTheme, setChara } from "./theme.js";

export default function Root() {
  const store = useMemo(() => getStore(), []);
  const [ready, setReady] = useState(false);
  const [slots, setSlots] = useState([]);
  const [view, setView] = useState("slots");            // slots | play | backup
  const [from, setFrom] = useState("slots");            // バックアップを ひらく まえの 画面
  const [session, setSession] = useState(null);         // { id, initial, meta, key }
  const [persistInfo, setPersistInfo] = useState(null);

  const refresh = useCallback(async () => { setSlots(await store.readSlots()); }, [store]);
  const askPersist = useCallback(() => { requestPersistence().then(setPersistInfo); }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      try { await store.migrate(); } catch (e) { /* 移行に しっぱいしても、もとの セーブは のこっている */ }
      try { await refresh(); } catch (e) { /* ignore */ }
      if (!off) setReady(true);
      askPersist();
    })();
    return () => { off = true; };
  }, [store, refresh, askPersist]);

  // スロットえらび・バックアップの 画面は、どの スロットの テーマ・背景にも しない
  useEffect(() => { if (view !== "play" && !(view === "backup" && from === "play")) { setTheme(undefined); setChara(null); } }, [view, from]);

  const load = async (id) => {
    const [initial, meta] = await Promise.all([store.readData(id), store.readMeta(id)]);
    return { id, initial, meta, key: `${id}-${Date.now()}` };
  };
  const enter = async (id) => { askPersist(); setSession(await load(id)); setView("play"); };
  const create = async (id, name) => { askPersist(); await createSlot(store, id, name); await refresh(); await enter(id); };
  const rename = async (id, name) => { await renameSlot(store, id, name); await refresh(); };
  const leave = async () => { setSession(null); setView("slots"); await refresh(); };
  const openBackup = (f) => { setFrom(f); setView("backup"); };
  const [touched, setTouched] = useState(false);
  const closeBackup = async () => {
    await refresh();
    if (from === "play" && session) {
      // いま あそんでいる スロットを コードで もどした／ひとつ前に もどした ときは、あたらしい きろくで はじめなおす
      if (touched) setSession(await load(session.id));
      setView("play");
    } else setView("slots");
    setTouched(false);
  };

  if (!ready) return <div className="kk-root"><Style /><div className="kk-frame"><div className="kk-h2" style={{ marginTop: 60, textAlign: "center" }}>よみこみちゅう…</div></div></div>;

  const playing = session && (view === "play" || (view === "backup" && from === "play"));
  return (
    <>
      {playing && (
        <div style={view === "play" ? undefined : { display: "none" }}>
          <App key={session.key} slotId={session.id} initial={session.initial} meta={session.meta} store={store}
            onOpenBackup={() => openBackup("play")} onLeave={leave} />
        </div>
      )}
      {view === "slots" && (
        <div className="kk-root"><Style /><div className="kk-frame">
          <SlotSelect slots={slots} onEnter={enter} onCreate={create} onRename={rename} onOpenBackup={() => openBackup("slots")} />
        </div></div>
      )}
      {view === "backup" && (
        <div className="kk-root"><Style /><div className="kk-frame">
          <BackupScreen store={store} persistInfo={persistInfo} onClose={closeBackup}
            onChanged={(id) => { if (session && id === session.id) setTouched(true); }} />
        </div></div>
      )}
    </>
  );
}
