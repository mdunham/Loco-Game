import { useState } from 'react';
import { DRIVERS, DRIVER_ORDER, LOOKOUT } from '../content/drivers';
import { LOCOMOTIVES, LOCO_ORDER } from '../content/locomotives';
import { STORIES, STORY_ORDER } from '../content/stories';
import type { DriverId, LocoId, StoryId } from '../content/types';
import { isStoryUnlocked } from '../sim/profile';
import { useGame } from '../state/store';
import { Portrait } from './Portrait';

export function NewRun() {
  const { go, profile, run, startRun } = useGame();
  const [story, setStory] = useState<StoryId>('frontier');
  const [driver, setDriver] = useState<DriverId>('patrick');
  const [loco, setLoco] = useState<LocoId>('kettle');
  const overwriting = run && !run.outcome;

  const begin = () => {
    if (overwriting && !window.confirm('You have a run in progress. Starting a new one will abandon it. Continue?')) return;
    startRun({ story, driver, loco });
  };

  const s = STORIES[story];
  return (
    <div className="screen scroll">
      <header className="bar">
        <button type="button" className="btn small" onClick={() => go('title')}>← Back</button>
        <h2>New run on The Line</h2>
      </header>

      <section>
        <h3>1. Story</h3>
        <div className="cards">
          {STORY_ORDER.map((id) => {
            const st = STORIES[id];
            const locked = !isStoryUnlocked(profile, id);
            return (
              <button key={id} type="button" className={`card ${story === id ? 'on' : ''}`} disabled={locked} onClick={() => setStory(id)} aria-pressed={story === id}>
                <strong>{st.name}{locked ? ' 🔒' : ''}</strong>
                <span>{locked ? 'Finish any run successfully to unlock.' : st.tagline}</span>
                {!locked && (
                  <span className="muted small">
                    ${st.startCash} start · ${st.deliveryPay}/delivery{st.deadlineDay ? ` · ${st.deadlineDay}-day deadline` : ''}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3>2. Driver</h3>
        <div className="cards two">
          {DRIVER_ORDER.map((id) => {
            const d = DRIVERS[id];
            return (
              <button key={id} type="button" className={`card person ${driver === id ? 'on' : ''}`} onClick={() => setDriver(id)} aria-pressed={driver === id}>
                <Portrait name={d.name} />
                <span>
                  <strong>{d.name}</strong> <span className="muted">· {d.role}</span>
                  <br />
                  {d.blurb}
                  <br />
                  <span className="perk">{d.perk}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="muted small">{LOOKOUT.name} rides along as lookout on every run.</p>
      </section>

      <section>
        <h3>3. Locomotive</h3>
        <div className="cards">
          {LOCO_ORDER.map((id) => {
            const l = LOCOMOTIVES[id];
            return (
              <button key={id} type="button" className={`card ${loco === id ? 'on' : ''}`} onClick={() => setLoco(id)} aria-pressed={loco === id}>
                <strong>{l.name}</strong>
                <span className="muted small">{l.era}</span>
                <span>{l.blurb}</span>
                <span className="muted small">
                  {l.milesPerDay} mi/day · lease ${l.lease}{l.waterPerDay ? ' · needs water' : ''}{l.fuelPriceMult > 1 ? ' · pricey fuel' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="sticky-foot">
        <span>
          {s.name} · {DRIVERS[driver].name} · {LOCOMOTIVES[loco].name} · starting cash ${s.startCash - LOCOMOTIVES[loco].lease}
        </span>
        <button type="button" className="btn primary" onClick={begin}>Leave Ember Tank →</button>
      </div>
    </div>
  );
}
