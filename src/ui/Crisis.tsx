import { useEffect, useRef, useState } from 'react';
import { LOCOMOTIVES } from '../content/locomotives';
import { GRADE_LENGTH, climbResult, newGrade, slipThreshold, stepGrade, onWetPatch, type GradeState } from '../sim/grade';
import * as sim from '../sim/run';
import type { RunState } from '../sim/run';
import { GradeScene } from '../render/LineScene';
import { useGame } from '../state/store';
import { HornButton } from './HornButton';

/**
 * Switchback grade crisis. The choice and its outcome are applied by the
 * simulation exactly once (resolveCrisis); the climb itself runs locally and
 * only its final result is committed.
 */
export function Crisis({ run }: { run: RunState }) {
  const [climbing, setClimbing] = useState(false);
  const act = useGame((s) => s.act);
  const opts = { helper: sim.HELPER_COST, canHelper: run.cash >= sim.HELPER_COST };
  if (climbing) return <Climb run={run} onDone={() => setClimbing(false)} />;
  const lastStall = run.journal[run.journal.length - 1]?.includes('stalls');
  return (
    <div className="screen line">
      <div className="viewport short">
        <GradeScene loco={run.loco} position={0} length={GRADE_LENGTH} speed={0} slipping={false} wetPatches={newGrade(run.seed, 0).patches} />
      </div>
      <div className="panel-area">
        <div className="panel event">
          <h3>Crisis: the Switchback grade</h3>
          <p>
            {lastStall
              ? 'You slid back to the foot of the hill. The rails are still slick in places. What now?'
              : 'The worst grade on the line rises ahead, and the rails are wet in patches. Emmy: "If the drivers slip, we will be rolling backwards before you know it."'}
          </p>
          <div className="choices">
            <button type="button" className="btn choice primary" onClick={() => setClimbing(true)}>
              <strong>Take it yourself</strong>
              <span className="muted small">Feather the throttle and drop sand on the wet patches. You have {run.sand} sand.</span>
            </button>
            <button type="button" className="btn choice" onClick={() => act((r) => sim.resolveCrisis(r, { kind: 'double' }))}>
              <strong>Double the hill</strong>
              <span className="muted small">Split the train and make two trips. Safe, but it costs {sim.DOUBLE_DAYS} days and {sim.DOUBLE_FUEL} fuel.</span>
            </button>
            <button type="button" className="btn choice" disabled={!opts.canHelper} onClick={() => act((r) => sim.resolveCrisis(r, { kind: 'helper' }))}>
              <strong>Hire a helper engine (${opts.helper})</strong>
              <span className="muted small">A pusher from the siding shoves you over the top.</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Climb({ run, onDone }: { run: RunState; onDone: () => void }) {
  const act = useGame((s) => s.act);
  const reducedMotion = useGame((s) => s.profile.settings.reducedMotion);
  const [g, setG] = useState<GradeState>(() => newGrade(run.seed, run.sand));
  const [throttle, setThrottle] = useState(50);
  const input = useRef({ throttle: 0.5, sand: false });
  const committed = useRef(false);

  useEffect(() => {
    input.current.throttle = throttle / 100;
  }, [throttle]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let state = g;
    const frame = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      state = stepGrade(state, { throttle: input.current.throttle, sand: input.current.sand }, run.loco, run.driver, dt);
      input.current.sand = false;
      setG(state);
      if (state.status === 'climbing') raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // Run once per mount: the loop owns its own state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    if (committed.current) return;
    committed.current = true;
    act((r) => sim.resolveCrisis(r, { kind: 'climb', result: climbResult(g) }));
    onDone();
  };

  const threshold = slipThreshold(g, run.loco, run.driver);
  const wet = onWetPatch(g);
  return (
    <div className="screen line">
      <div className="viewport">
        <GradeScene loco={run.loco} position={g.position} length={GRADE_LENGTH} speed={g.speed} slipping={g.slipping} wetPatches={g.patches} reducedMotion={reducedMotion} />
        <div className="overlay top">
          <div className="meter" aria-label={`${Math.round((g.position / GRADE_LENGTH) * 100)}% up the grade`}>
            <div className="fill" style={{ width: `${(g.position / GRADE_LENGTH) * 100}%` }} />
          </div>
        </div>
        <div className="overlay speedo">
          <span className="big">{(g.speed * 2.237).toFixed(0)}</span> mph
          {g.slipping && <div className="warn">WHEELSLIP! Ease off!</div>}
          {!g.slipping && wet && <div className="muted">Wet rail</div>}
          {g.sandTimer > 0 && <div className="good">Sanding</div>}
        </div>
      </div>
      {g.status === 'climbing' ? (
        <div className="controls">
          <label className="throttle">
            <span>Throttle {throttle}% <span className="muted small">(grip limit ~{Math.round(threshold * 100)}%)</span></span>
            <input type="range" min={0} max={100} step={1} value={throttle} onChange={(e) => setThrottle(Number(e.target.value))} aria-label="Throttle" />
          </label>
          <button type="button" className="btn" disabled={g.sandLeft <= 0 || g.sandTimer > 0} onClick={() => { input.current.sand = true; }}>
            Sand ({g.sandLeft})
          </button>
          <HornButton horn={LOCOMOTIVES[run.loco].horn} />
        </div>
      ) : (
        <div className="panel-area">
          <div className={`panel ${g.status === 'summit' ? 'win' : 'lose'}`}>
            <h3>{g.status === 'summit' ? 'Over the top!' : 'Stalled!'}</h3>
            <p>
              {g.status === 'summit'
                ? `You crested the Switchback grade with ${g.slips} slip${g.slips === 1 ? '' : 's'} and ${g.sandUsed} sand used.`
                : 'The train ground to a halt and rolled back down. It cost some time and wear. You can try again or pick another way up.'}
            </p>
            <button type="button" className="btn primary" onClick={finish}>Continue</button>
          </div>
        </div>
      )}
    </div>
  );
}
