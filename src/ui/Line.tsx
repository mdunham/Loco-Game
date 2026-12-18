import { useEffect, useState } from 'react';
import { DRIVERS, LOOKOUT } from '../content/drivers';
import { EVENTS } from '../content/events';
import { LOCOMOTIVES } from '../content/locomotives';
import { PACES, PACE_ORDER } from '../content/pace';
import { DEPOTS, LEGS } from '../content/route';
import { STORIES } from '../content/stories';
import * as sim from '../sim/run';
import type { BuyItem, RunState } from '../sim/run';
import { LineScene } from '../render/LineScene';
import { useGame } from '../state/store';
import { Crisis } from './Crisis';
import { HornButton } from './HornButton';
import { Portrait } from './Portrait';

export function Line() {
  const { run, go } = useGame();
  if (!run) {
    return (
      <div className="screen center">
        <p>No run in progress.</p>
        <button type="button" className="btn primary" onClick={() => go('newRun')}>Start one</button>
      </div>
    );
  }
  if (run.phase === 'crisis') return <Crisis run={run} />;
  return <LineView run={run} />;
}

function LineView({ run }: { run: RunState }) {
  const { go, act, profile } = useGame();
  const [paused, setPaused] = useState(false);
  const [resultFor, setResultFor] = useState<number | null>(null);
  const leg = sim.currentLeg(run);
  const travelling = run.phase === 'travel';
  const showingResult = resultFor !== null;
  const moving = travelling && !paused && !showingResult;

  // One simulated day per tick while travelling. Saved after every tick.
  useEffect(() => {
    if (!moving) return;
    const id = window.setInterval(() => act(sim.travelTick), profile.settings.travelSpeedMs);
    return () => window.clearInterval(id);
  }, [moving, act, profile.settings.travelSpeedMs]);

  const terrain = leg?.terrain ?? (run.depotIndex >= LEGS.length ? 'prairie' : 'prairie');
  const result = resultFor !== null ? run.eventLog.find((e) => e.instanceId === resultFor) ?? null : null;

  return (
    <div className="screen line">
      <div className="viewport short">
        <LineScene loco={run.loco} terrain={terrain} moving={moving} progress={sim.legProgress(run)} reducedMotion={profile.settings.reducedMotion} />
        <div className="overlay top">
          <button type="button" className="btn small" onClick={() => go('title')}>☰ Menu</button>
          <RouteBar run={run} />
        </div>
      </div>
      <Hud run={run} />
      <div className="panel-area">
        {run.phase === 'depot' && <DepotPanel run={run} />}
        {run.phase === 'travel' && !showingResult && (
          <TravelPanel run={run} paused={paused} setPaused={setPaused} />
        )}
        {run.phase === 'event' && run.pendingEvent && (
          <EventCard run={run} onResolved={(id) => setResultFor(id)} />
        )}
        {showingResult && result && run.phase !== 'event' && (
          <div className="panel event">
            <h3>{EVENTS[result.eventId]?.title}</h3>
            <p>{result.text}</p>
            <Effects effects={result.effects} />
            <button type="button" className="btn primary" onClick={() => setResultFor(null)}>Continue</button>
          </div>
        )}
        {run.phase === 'ended' && <EndPanel run={run} />}
      </div>
    </div>
  );
}

function RouteBar({ run }: { run: RunState }) {
  const total = LEGS.reduce((a, l) => a + l.miles, 0);
  const done = sim.totalMilesDone(run);
  return (
    <div className="route" aria-label={`${Math.round(done)} of ${total} miles`}>
      <div className="track-line">
        <div className="fill" style={{ width: `${(done / total) * 100}%` }} />
        {DEPOTS.map((d, i) => {
          const at = LEGS.slice(0, i).reduce((a, l) => a + l.miles, 0) / total;
          return <span key={d.id} className={`stop ${i <= run.depotIndex ? 'past' : ''}`} style={{ left: `${at * 100}%` }} title={d.name} />;
        })}
      </div>
    </div>
  );
}

function Hud({ run }: { run: RunState }) {
  const caps = sim.caps(run);
  const loco = LOCOMOTIVES[run.loco];
  const story = STORIES[run.story];
  const item = (label: string, v: number, cap?: number, low?: number) => (
    <div className={`stat ${low !== undefined && v <= low ? 'low' : ''}`}>
      <span className="muted">{label}</span>
      <strong>{Math.round(v)}{cap !== undefined && Number.isFinite(cap) ? <small>/{cap}</small> : null}</strong>
    </div>
  );
  return (
    <div className="hud">
      <div className="stat"><span className="muted">Day</span><strong>{Math.floor(run.day)}{story.deadlineDay ? <small>/{story.deadlineDay}</small> : null}</strong></div>
      <div className={`stat ${run.cash < 50 ? 'low' : ''}`}><span className="muted">Cash</span><strong>${Math.round(run.cash)}</strong></div>
      {item('Fuel', run.fuel, caps.fuel, sim.dailyRates(run).fuel * 2)}
      {loco.waterPerDay > 0 && item('Water', run.water, caps.water, sim.dailyRates(run).water * 2)}
      {item('Food', run.supplies, undefined, 6)}
      {item('Engine', run.condition, undefined, 25)}
      {item('Crew', run.morale, undefined, 25)}
      {item('Spares', run.spares)}
      {item('Sand', run.sand)}
    </div>
  );
}

const BUY_LABELS: Record<BuyItem, string> = { fuel: 'Fuel', water: 'Water', supplies: 'Food', spares: 'Spare parts', sand: 'Sand' };

function DepotPanel({ run }: { run: RunState }) {
  const act = useGame((s) => s.act);
  const depot = DEPOTS[run.depotIndex]!;
  const next = LEGS[run.depotIndex];
  const loco = LOCOMOTIVES[run.loco];
  const items: BuyItem[] = ['fuel', ...(loco.waterPerDay > 0 ? (['water'] as BuyItem[]) : []), 'supplies', 'spares', 'sand'];
  const rates = sim.dailyRates(run);
  const estDays = next ? next.miles / rates.miles : 0;
  const repairAll = sim.repairQuote(run, 100);
  return (
    <div className="panel depot">
      <h3>{depot.name}</h3>
      <p className="muted">{depot.blurb}</p>
      {next && (
        <p>
          Next: <strong>{next.name}</strong> to {DEPOTS[run.depotIndex + 1]!.name}, {next.miles} miles. That's about {estDays.toFixed(1)} days at {PACES[run.pace].name.toLowerCase()} pace, needing roughly {Math.ceil(estDays * rates.fuel)} fuel
          {loco.waterPerDay > 0 ? `, ${Math.ceil(estDays * rates.water)} water` : ''} and {Math.ceil(estDays * rates.supplies)} food.
        </p>
      )}
      <div className="shop">
        {items.map((it) => {
          const price = sim.unitPrice(run, it);
          const max = sim.maxBuyable(run, it);
          const step = it === 'spares' || it === 'sand' ? 1 : 10;
          return (
            <div key={it} className="shop-row">
              <span>{BUY_LABELS[it]} <span className="muted small">${price.toFixed(2)} ea · have {Math.round(run[it])}</span></span>
              <span className="row tight">
                <button type="button" className="btn small" disabled={max <= 0} onClick={() => act((r) => sim.buy(r, it, step))}>+{step}</button>
                <button type="button" className="btn small" disabled={max <= 0} onClick={() => act((r) => sim.buy(r, it, max))}>Fill ({max})</button>
              </span>
            </div>
          );
        })}
        <div className="shop-row">
          <span>Repairs <span className="muted small">engine {Math.round(run.condition)}%</span></span>
          <span className="row tight">
            <button type="button" className="btn small" disabled={repairAll.points <= 0} onClick={() => act((r) => sim.repair(r, 10))}>+10%</button>
            <button type="button" className="btn small" disabled={repairAll.points <= 0} onClick={() => act((r) => sim.repair(r, 100))}>
              Full (${repairAll.cost})
            </button>
          </span>
        </div>
      </div>
      <PacePicker run={run} />
      <div className="row">
        <button type="button" className="btn" onClick={() => act(sim.rest)}>Rest a day (+crew)</button>
        <button type="button" className="btn primary" onClick={() => act(sim.depart)}>Depart →</button>
      </div>
    </div>
  );
}

function PacePicker({ run }: { run: RunState }) {
  const setPace = useGame((s) => s.setPace);
  return (
    <div className="pace" role="radiogroup" aria-label="Pace">
      {PACE_ORDER.map((p) => (
        <button key={p} type="button" role="radio" aria-checked={run.pace === p} className={`tab ${run.pace === p ? 'on' : ''}`} onClick={() => setPace(p)} title={PACES[p].blurb}>
          {PACES[p].name}
        </button>
      ))}
    </div>
  );
}

function TravelPanel({ run, paused, setPaused }: { run: RunState; paused: boolean; setPaused: (b: boolean) => void }) {
  const act = useGame((s) => s.act);
  const leg = sim.currentLeg(run)!;
  return (
    <div className="panel travel">
      <h3>{leg.name}</h3>
      <p className="muted">{Math.round(run.legMiles)} of {leg.miles} miles to {DEPOTS[run.depotIndex + 1]!.name}</p>
      <PacePicker run={run} />
      <div className="row">
        <button type="button" className="btn" onClick={() => setPaused(!paused)}>{paused ? '▶ Roll on' : '⏸ Stop the train'}</button>
        <button type="button" className="btn" disabled={run.spares <= 0 || run.condition >= 100} onClick={() => act(sim.fieldRepair)}>🔧 Field repair (1 spare)</button>
        <HornButton horn={LOCOMOTIVES[run.loco].horn} />
      </div>
      <Journal run={run} />
    </div>
  );
}

function EventCard({ run, onResolved }: { run: RunState; onResolved: (instanceId: number) => void }) {
  const act = useGame((s) => s.act);
  const pend = run.pendingEvent!;
  const ev = EVENTS[pend.eventId]!;
  return (
    <div className="panel event" role="dialog" aria-labelledby="ev-title">
      <div className="speaker">
        <Portrait name={LOOKOUT.name} />
        <div>
          <h3 id="ev-title">{ev.title}</h3>
          <p>{ev.text}</p>
        </div>
      </div>
      <div className="choices">
        {ev.choices.map((c) => {
          const ok = sim.choiceAvailable(run, c);
          return (
            <button
              key={c.id}
              type="button"
              className="btn choice"
              disabled={!ok}
              onClick={() => {
                act((r) => sim.resolveEvent(r, pend.instanceId, c.id));
                onResolved(pend.instanceId);
              }}
            >
              <strong>{c.label}</strong>
              {c.hint && <span className="muted small">{c.hint}</span>}
              {!ok && c.requires && <span className="warn small">Needs {c.requires.map((q) => `${q.min} ${q.resource}`).join(', ')}</span>}
            </button>
          );
        })}
      </div>
      {ev.id === 'cattle' && <HornButton horn={LOCOMOTIVES[run.loco].horn} label="Try the horn" keyboard={false} />}
    </div>
  );
}

const EFFECT_LABELS: Record<string, string> = { cash: 'cash', fuel: 'fuel', water: 'water', supplies: 'food', spares: 'spares', sand: 'sand', condition: 'engine', morale: 'crew', days: 'days' };

function Effects({ effects }: { effects: Record<string, number | undefined> }) {
  const parts = Object.entries(effects).filter(([, v]) => v);
  if (!parts.length) return null;
  return (
    <p className="effects">
      {parts.map(([k, v]) => (
        <span key={k} className={(k === 'days' ? -(v ?? 0) : (v ?? 0)) >= 0 ? 'good' : 'bad'}>
          {(v ?? 0) > 0 ? '+' : ''}{k === 'cash' ? `$${v}` : v} {EFFECT_LABELS[k] ?? k}
        </span>
      ))}
    </p>
  );
}

function Journal({ run }: { run: RunState }) {
  return (
    <details className="journal">
      <summary>Journal</summary>
      <ul>{run.journal.slice(-8).reverse().map((j, i) => <li key={i}>{j}</li>)}</ul>
    </details>
  );
}

function EndPanel({ run }: { run: RunState }) {
  const { endRunAndClear, go } = useGame();
  const o = run.outcome!;
  const win = o.result === 'success';
  return (
    <div className={`panel end ${win ? 'win' : 'lose'}`}>
      <h3>{win ? 'The line is complete!' : 'End of the line'}</h3>
      <p>
        {win
          ? `${DRIVERS[run.driver].name} brought the ${LOCOMOTIVES[run.loco].name} into ${DEPOTS[DEPOTS.length - 1]!.name} on day ${Math.floor(o.day)}.`
          : `The run ended on day ${Math.floor(o.day)}: ${sim.causeText(o.cause)}`}
      </p>
      <p className="score">Score: {o.score}</p>
      {win && run.story !== 'midnight' && <p className="good">The Midnight story is now unlocked.</p>}
      <div className="row">
        <button type="button" className="btn primary" onClick={() => { endRunAndClear(); go('newRun'); }}>New run</button>
        <button type="button" className="btn" onClick={endRunAndClear}>Title</button>
      </div>
      <Journal run={run} />
    </div>
  );
}
