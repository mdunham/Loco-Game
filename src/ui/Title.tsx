import { useEffect, useState } from 'react';
import { DEPOTS } from '../content/route';
import { STORIES } from '../content/stories';
import { fetchTotal, knownTotal, myMeters } from '../net/meters';
import { useGame } from '../state/store';

/** The Line (story mode) is hidden from the menu for now; the code and saves stay. */
const SHOW_STORY = false;

/** Digits for the counter: at least seven, like an old odometer. */
export function odometerDigits(total: number): string {
  return Math.max(0, Math.floor(total)).toString().padStart(7, '0');
}

function MetersCounter() {
  const [total, setTotal] = useState<number | null | undefined>(() => knownTotal() ?? undefined);
  const mine = myMeters();
  useEffect(() => {
    let live = true;
    const get = () => void fetchTotal().then((t) => live && setTotal((prev) => t ?? (prev === undefined ? null : prev)));
    get();
    const id = window.setInterval(get, 20_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);
  const digits = total == null ? '-------' : odometerDigits(total);
  return (
    <section className="odometer" aria-live="polite" aria-label={total == null ? 'Meters driven counter' : `${Math.floor(total).toLocaleString()} meters driven by every player`}>
      <div className="odo-digits" aria-hidden="true">
        {[...digits].map((d, i) => (
          <span key={i} className="odo-digit">{d}</span>
        ))}
        <span className="odo-unit">m</span>
      </div>
      <p className="odo-caption">
        {total === undefined ? 'Reading the counter…' : total === null ? 'Counter offline right now. Your meters are saved and sent later.' : 'meters driven by every player, all together'}
      </p>
      {mine >= 1 && <p className="odo-mine">Yours: {Math.floor(mine).toLocaleString()} m</p>}
    </section>
  );
}

export function Title() {
  const { go, run, profile } = useGame();
  const active = run && !run.outcome ? run : null;
  const ended = run?.outcome ? run : null;
  return (
    <div className="screen title">
      <div className="hero">
        <img src="/icon.svg" alt="" className="logo" width={96} height={96} />
        <h1>Loco</h1>
        <p className="tagline">Drive steam, diesel and high-speed trains. Throw the switches, couple the cars, lean on the horn.</p>
      </div>
      <nav className="menu">
        {SHOW_STORY && active && (
          <button type="button" className="btn" onClick={() => go('line')}>
            Continue story: {STORIES[active.story].name}, day {Math.floor(active.day)} near {DEPOTS[active.depotIndex]!.name}
          </button>
        )}
        {SHOW_STORY && ended && (
          <button type="button" className="btn" onClick={() => go('line')}>
            See last run result
          </button>
        )}
        <button type="button" className="btn primary" onClick={() => go('yard')}>
          🚂 Play now
        </button>
        {SHOW_STORY ? (
          <button type="button" className="btn" onClick={() => go('newRun')}>
            {active ? 'Start a new run on The Line (story)' : 'The Line: story mode'}
          </button>
        ) : (
          <MetersCounter />
        )}
        <button type="button" className="btn" onClick={() => go('saves')}>
          Saves & settings
        </button>
      </nav>
      <p className="muted small center">
        {SHOW_STORY && `${profile.successfulRuns} completed run${profile.successfulRuns === 1 ? '' : 's'} · `}Your saves stay in this browser. Only meters driven are sent, for the counter.
      </p>
    </div>
  );
}
