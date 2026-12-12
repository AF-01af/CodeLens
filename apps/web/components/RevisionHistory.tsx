"use client";
import { useEffect, useState } from "react";
import type { listRevisions } from "@project/domain";
import { CodeViewer } from "./CodeViewer";

export function RevisionHistory({ id, original, canRevise }: { id: string; original: string; canRevise: boolean }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listRevisions>> | null>(null);
  const [code, setCode] = useState(original);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const url = "/api/submissions/" + encodeURIComponent(id) + "/revisions";
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then(async r => {
      if (!r.ok) throw Error();
      const history: Awaited<ReturnType<typeof listRevisions>> = await r.json();
      if (!controller.signal.aborted) { setRows(history); setCode(history[0]?.code ?? original); }
    }).catch(() => { if (!controller.signal.aborted) setMessage("Could not load revision history."); });
    return () => controller.abort();
  }, [url, original, reload]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!rows || busy) return;
    setBusy(true);
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, note, previousVersion: rows[0]?.version ?? 1 }) });
      const result = await r.json();
      if (!r.ok) { setMessage(result.error.message); return; }
      setNote(""); setRows(null); setMessage("Revision saved."); setReload(n => n+1);
    } catch { setMessage("Could not confirm the revision. Your edits are still here."); }
    finally { setBusy(false); }
  }
  return <section className="revision-history"><h4>Submission history</h4>
    {rows ? <><p>Version 1 is the original source linked to peer comments.</p>
      {rows.map(r => <details key={r.version}><summary>Version {r.version} · {r.note}</summary><CodeViewer code={r.code} label={"Version " + r.version} numbered/></details>)}
      {canRevise && <details><summary>Revise after feedback</summary><form onSubmit={save} data-unsaved={code !== (rows[0]?.code ?? original) || !!note}>
        <label>Revised source<textarea required spellCheck={false} rows={8} maxLength={200000} value={code} onChange={e => setCode(e.target.value)} /></label>
        <label>What did you change?<input required maxLength={1000} value={note} onChange={e => setNote(e.target.value)}/></label>
        <button className="control" disabled={busy || !note.trim() || !code.trim() || code === (rows[0]?.code ?? original)}>Save revision</button></form></details>}
      </> : !message ? <p>Loading versions…</p> : <button onClick={() => { setMessage(""); setReload(n => n+1); }}>Reload history</button>}
      <p role="status">{message}</p></section>;
}
