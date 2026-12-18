import { useRef, useState } from 'react';
import { setMasterVolume } from '../audio/horns';
import { buildExport, exportFileName, parseImport, applyImport, type ImportPreview } from '../save/transfer';
import { readBackup } from '../save/storage';
import { PROFILE_KEY, RUN_KEY } from '../save/schemas';
import { useGame } from '../state/store';

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Saves() {
  const { go, store, profile, problems, updateSettings, reload, restoreSlotBackup, discardSlot, saveError } = useGame();
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const s = profile.settings;
  const runBackup = readBackup(store, RUN_KEY);
  const profileBackup = readBackup(store, PROFILE_KEY);

  const onExport = () => {
    const now = new Date();
    download(exportFileName(now), JSON.stringify(buildExport(store, now), null, 2));
    setMsg('Save exported. Keep the file somewhere safe.');
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const r = parseImport(await f.text());
    if (fileRef.current) fileRef.current.value = '';
    if (!r.ok) {
      setPreview(null);
      setMsg(r.error);
      return;
    }
    setPreview(r);
    setMsg(null);
  };

  const confirmImport = () => {
    if (!preview) return;
    applyImport(store, preview);
    reload();
    setPreview(null);
    setMsg('Import complete. Your previous data was backed up first.');
  };

  return (
    <div className="screen scroll">
      <header className="bar">
        <button type="button" className="btn small" onClick={() => go('title')}>← Back</button>
        <h2>Saves & settings</h2>
      </header>

      {saveError && <p className="warn">{saveError}</p>}
      {problems.map((p) => (
        <section key={p.slot} className="panel warn">
          <h3>Your {p.slot === 'run' ? 'saved run' : 'profile'} can't be read</h3>
          <p>{p.status === 'future' ? 'It was saved by a newer version of Loco. Update the game to keep it.' : `It looks damaged (${p.detail}).`} Nothing has been overwritten.</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => download(`loco-unreadable-${p.slot}.json`, p.raw)}>Download raw data</button>
            {p.hasBackup && <button type="button" className="btn" onClick={() => restoreSlotBackup(p.slot)}>Restore last good backup</button>}
            <button type="button" className="btn danger" onClick={() => {
              if (window.confirm(`Discard the unreadable ${p.slot}? A copy stays in this browser's storage under "unreadable", but the game will start fresh.`)) discardSlot(p.slot);
            }}>Discard and start fresh</button>
          </div>
        </section>
      ))}

      <section className="panel">
        <h3>Where your progress lives</h3>
        <p>
          Loco saves only in this browser on this device. There are no accounts, and nothing is sent to a server.
          Clearing site data, private browsing, or switching browsers or devices will lose it.
          To keep it safe or move it, export a save file and import it elsewhere.
        </p>
        <p className="muted small">
          Profile: {profile.successfulRuns} completed / {profile.runsStarted} started · Midnight {profile.unlocks.midnight ? 'unlocked' : 'locked'}
          {profileBackup ? ` · profile backup ${new Date(profileBackup.savedAt).toLocaleString()}` : ''}
          {runBackup ? ` · run backup ${new Date(runBackup.savedAt).toLocaleString()}` : ''}
        </p>
        <div className="row">
          <button type="button" className="btn primary" onClick={onExport}>Export save file</button>
          <label className="btn">
            Import save file
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
        </div>
        {msg && <p role="status">{msg}</p>}
        {preview && (
          <div className="panel inset">
            <strong>Import this save?</strong>
            <ul>{preview.summary.map((l) => <li key={l}>{l}</li>)}</ul>
            <p className="muted small">This replaces your current profile{preview.run ? ' and run' : ' and clears any run in progress'}. Your current data is backed up first.</p>
            <div className="row">
              <button type="button" className="btn primary" onClick={confirmImport}>Yes, import</button>
              <button type="button" className="btn" onClick={() => setPreview(null)}>Cancel</button>
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <h3>Settings</h3>
        <label className="setting">
          <span>Volume {Math.round(s.volume * 100)}%</span>
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => {
            const v = Number(e.target.value);
            setMasterVolume(v);
            updateSettings({ volume: v });
          }} />
        </label>
        <label className="setting">
          <span>Travel speed: {(s.travelSpeedMs / 1000).toFixed(1)} s per day</span>
          <input type="range" min={400} max={3000} step={100} value={s.travelSpeedMs} onChange={(e) => updateSettings({ travelSpeedMs: Number(e.target.value) })} />
        </label>
        <label className="setting check">
          <input type="checkbox" checked={s.reducedMotion} onChange={(e) => updateSettings({ reducedMotion: e.target.checked })} />
          <span>Reduce motion (no camera sway or particles)</span>
        </label>
      </section>
    </div>
  );
}
