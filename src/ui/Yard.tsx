import { useEffect, useRef, useState } from 'react';
import { LOCOMOTIVES, LOCO_ORDER } from '../content/locomotives';
import type { LocoId } from '../content/types';
import { YardScene } from '../render/YardScene';
import { MPS_TO_MPH, stepDrive, type DriveState } from '../sim/drive';
import { useGame } from '../state/store';
import { HornButton } from './HornButton';

/** The Yard: free-drive playground. The drive sim runs here; the scene only draws refs. */
export function Yard() {
  const go = useGame((s) => s.go);
  const reducedMotion = useGame((s) => s.profile.settings.reducedMotion);
  const [loco, setLoco] = useState<LocoId>('kettle');
  const [throttle, setThrottle] = useState(0);
  const [braking, setBraking] = useState(false);
  const [mph, setMph] = useState(0);
  const positionRef = useRef(0);
  const speedRef = useRef(0);
  const input = useRef({ throttle: 0, brake: 0 });
  useEffect(() => {
    input.current = { throttle: throttle / 100, brake: braking ? 1 : 0 };
  }, [throttle, braking]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let state: DriveState = { position: positionRef.current, speed: 0 };
    let uiTimer = 0;
    const spec = LOCOMOTIVES[loco].yard;
    const frame = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      state = stepDrive(state, input.current, spec, dt);
      positionRef.current = state.position;
      speedRef.current = state.speed;
      uiTimer += dt;
      if (uiTimer > 0.1) {
        uiTimer = 0;
        setMph(Math.round(state.speed * MPS_TO_MPH));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [loco]);

  // Keyboard: W/↑ throttle up, S/↓ throttle down, B hold brake.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') setThrottle((t) => Math.min(100, t + 10));
      else if (e.code === 'KeyS' || e.code === 'ArrowDown') setThrottle((t) => Math.max(0, t - 10));
      else if (e.code === 'KeyB') setBraking(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyB') setBraking(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const switchLoco = (id: LocoId) => {
    if (id === loco) return;
    speedRef.current = 0;
    setThrottle(0);
    setLoco(id);
  };

  const l = LOCOMOTIVES[loco];
  return (
    <div className="screen yard">
      <div className="viewport">
        <YardScene loco={loco} positionRef={positionRef} speedRef={speedRef} reducedMotion={reducedMotion} />
        <div className="overlay top">
          <button type="button" className="btn small" onClick={() => go('title')}>← Title</button>
          <div className="tabs" role="tablist" aria-label="Locomotive">
            {LOCO_ORDER.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={id === loco} className={`tab ${id === loco ? 'on' : ''}`} onClick={() => switchLoco(id)}>
                {LOCOMOTIVES[id].name}
              </button>
            ))}
          </div>
        </div>
        <div className="overlay speedo" aria-live="off">
          <span className="big">{mph}</span> mph
          <div className="muted">{l.name} · {l.era}</div>
        </div>
      </div>
      <div className="controls">
        <label className="throttle">
          <span>Throttle {throttle}%</span>
          <input type="range" min={0} max={100} step={5} value={throttle} onChange={(e) => setThrottle(Number(e.target.value))} aria-label="Throttle" />
        </label>
        <button
          type="button"
          className={`btn brake ${braking ? 'active' : ''}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setBraking(true);
          }}
          onPointerUp={() => setBraking(false)}
          onPointerCancel={() => setBraking(false)}
          onLostPointerCapture={() => setBraking(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          ✋ Brake
        </button>
        <HornButton horn={l.horn} />
      </div>
      <p className="hint muted">Hold the horn or Space · W/S throttle · hold B to brake</p>
    </div>
  );
}
