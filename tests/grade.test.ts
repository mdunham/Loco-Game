import { describe, expect, it } from 'vitest';
import { DRIVERS, DRIVER_ORDER } from '../src/content/drivers';
import { LOCOMOTIVES, LOCO_ORDER } from '../src/content/locomotives';
import {
  autoDrive,
  climbResult,
  GRADE_LENGTH,
  gradePatches,
  gripAt,
  newGrade,
  onWetPatch,
  slipThreshold,
  stepGrade,
  type GradeState,
} from '../src/sim/grade';

const DT = 1 / 30;

describe('grade: wet patches', () => {
  it('are deterministic per seed', () => {
    for (let seed = 0; seed < 20; seed++) expect(gradePatches(seed)).toEqual(gradePatches(seed));
  });

  it('differ between seeds', () => {
    const distinct = new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(gradePatches(i))));
    expect(distinct.size).toBeGreaterThan(15);
  });

  it('are ordered, non-overlapping, inside the grade, with bounded grip loss', () => {
    for (let seed = 0; seed < 100; seed++) {
      const ps = gradePatches(seed);
      expect(ps.length).toBeGreaterThan(0);
      let prevEnd = 0;
      for (const p of ps) {
        expect(p.start).toBeGreaterThanOrEqual(90);
        expect(p.start).toBeGreaterThan(prevEnd);
        expect(p.end).toBeGreaterThan(p.start);
        expect(p.end - p.start).toBeGreaterThanOrEqual(30);
        expect(p.end - p.start).toBeLessThan(80);
        expect(p.start).toBeLessThan(GRADE_LENGTH - 60);
        expect(p.gripLoss).toBeGreaterThanOrEqual(0.15);
        expect(p.gripLoss).toBeLessThan(0.35);
        prevEnd = p.end;
      }
    }
  });

  it('newGrade starts climbing at the foot with the requested sand', () => {
    const g = newGrade(5, 3);
    expect(g).toMatchObject({ position: 0, time: 0, slipping: false, slips: 0, sandLeft: 3, sandUsed: 0, sandTimer: 0, status: 'climbing' });
    expect(g.speed).toBeGreaterThan(0);
    expect(g.patches).toEqual(gradePatches(5));
  });

  it('grip drops on a wet patch', () => {
    const g = newGrade(1, 0);
    const p = g.patches[0]!;
    const dry = gripAt(g, 'road', 'matthew');
    const wet: GradeState = { ...g, position: (p.start + p.end) / 2 };
    expect(onWetPatch(g)).toBe(false);
    expect(onWetPatch(wet)).toBe(true);
    expect(gripAt(wet, 'road', 'matthew')).toBeCloseTo(dry - p.gripLoss, 10);
    expect(dry).toBeCloseTo(LOCOMOTIVES.road.grip, 10);
  });

  it('patrick grips better than matthew', () => {
    const g = newGrade(1, 0);
    expect(gripAt(g, 'bullet', 'patrick') - gripAt(g, 'bullet', 'matthew')).toBeCloseTo(DRIVERS.patrick.gripBonus, 10);
  });
});

describe('grade: slipping', () => {
  // bullet/patrick dry threshold = (0.5 + 0.08) / 0.95 ~ 0.61
  const loco = 'bullet' as const;
  const driver = 'patrick' as const;

  it('slips when throttle exceeds the threshold, not below it', () => {
    const g = newGrade(1, 0);
    const th = slipThreshold(g, loco, driver);
    expect(th).toBeCloseTo((LOCOMOTIVES[loco].grip + DRIVERS[driver].gripBonus) / LOCOMOTIVES[loco].power, 10);
    expect(stepGrade(g, { throttle: th - 0.01, sand: false }, loco, driver, DT).slipping).toBe(false);
    const s = stepGrade(g, { throttle: th + 0.05, sand: false }, loco, driver, DT);
    expect(s.slipping).toBe(true);
    expect(s.slips).toBe(1);
    expect(s.slipTime).toBeCloseTo(DT, 10);
  });

  it('has hysteresis: must back off below 80% of the threshold to regain grip', () => {
    let g = newGrade(1, 0);
    const th = slipThreshold(g, loco, driver);
    g = stepGrade(g, { throttle: th + 0.1, sand: false }, loco, driver, DT);
    expect(g.slipping).toBe(true);
    // just under the threshold, but above 0.8 * threshold: still slipping, no new slip counted
    g = stepGrade(g, { throttle: th * 0.9, sand: false }, loco, driver, DT);
    expect(g.slipping).toBe(true);
    expect(g.slips).toBe(1);
    // below 0.8 * threshold: grip regained
    g = stepGrade(g, { throttle: th * 0.75, sand: false }, loco, driver, DT);
    expect(g.slipping).toBe(false);
    // re-exceed: second slip
    g = stepGrade(g, { throttle: th + 0.1, sand: false }, loco, driver, DT);
    expect(g.slips).toBe(2);
  });

  it('slipping cuts tractive effort', () => {
    const g = newGrade(1, 0);
    const th = slipThreshold(g, loco, driver);
    const grip = stepGrade(g, { throttle: th - 0.01, sand: false }, loco, driver, DT);
    const slip = stepGrade(g, { throttle: th + 0.05, sand: false }, loco, driver, DT);
    expect(slip.speed).toBeLessThan(grip.speed);
  });

  it('the kettle (grip > power) cannot slip on dry rail', () => {
    const g = newGrade(1, 0);
    expect(slipThreshold(g, 'kettle', 'matthew')).toBe(1);
    expect(stepGrade(g, { throttle: 1, sand: false }, 'kettle', 'matthew', DT).slipping).toBe(false);
  });
});

describe('grade: sand', () => {
  it('consumes one charge and raises the slip threshold while active', () => {
    const g = newGrade(1, 2);
    const before = slipThreshold(g, 'bullet', 'matthew');
    const s = stepGrade(g, { throttle: 0.3, sand: true }, 'bullet', 'matthew', DT);
    expect(s.sandLeft).toBe(1);
    expect(s.sandUsed).toBe(1);
    expect(s.sandTimer).toBeCloseTo(4 - DT, 10);
    expect(slipThreshold(s, 'bullet', 'matthew')).toBeCloseTo(before + 0.25 / LOCOMOTIVES.bullet.power, 10);
  });

  it('pressing again while sand is still running does not waste a charge', () => {
    let g = stepGrade(newGrade(1, 2), { throttle: 0.3, sand: true }, 'road', 'patrick', DT);
    g = stepGrade(g, { throttle: 0.3, sand: true }, 'road', 'patrick', DT);
    expect(g.sandLeft).toBe(1);
    expect(g.sandUsed).toBe(1);
  });

  it('sand runs out after its duration and can then be re-applied', () => {
    let g = stepGrade(newGrade(1, 2), { throttle: 0.5, sand: true }, 'kettle', 'patrick', DT);
    for (let i = 0; i < 4 / DT + 2; i++) g = stepGrade(g, { throttle: 0.5, sand: false }, 'kettle', 'patrick', DT);
    expect(g.sandTimer).toBe(0);
    g = stepGrade(g, { throttle: 0.5, sand: true }, 'kettle', 'patrick', DT);
    expect(g.sandLeft).toBe(0);
    expect(g.sandUsed).toBe(2);
  });

  it('no sand left: pressing does nothing', () => {
    const g = stepGrade(newGrade(1, 0), { throttle: 0.3, sand: true }, 'road', 'patrick', DT);
    expect(g.sandLeft).toBe(0);
    expect(g.sandUsed).toBe(0);
    expect(g.sandTimer).toBe(0);
  });
});

describe('grade: outcomes', () => {
  it('zero throttle stalls', () => {
    for (const loco of LOCO_ORDER) {
      let g = newGrade(3, 2);
      for (let i = 0; i < 30 * 60 && g.status === 'climbing'; i++) g = stepGrade(g, { throttle: 0, sand: false }, loco, 'patrick', DT);
      expect(g.status).toBe('stalled');
      expect(g.speed).toBe(0);
      expect(g.position).toBeLessThan(GRADE_LENGTH);
      expect(climbResult(g).summit).toBe(false);
    }
  });

  it('a finished grade is frozen', () => {
    let g = newGrade(3, 2);
    for (let i = 0; i < 30 * 60 && g.status === 'climbing'; i++) g = stepGrade(g, { throttle: 0, sand: false }, 'road', 'patrick', DT);
    expect(stepGrade(g, { throttle: 1, sand: true }, 'road', 'patrick', DT)).toBe(g);
  });

  it('dt spikes are clamped to 0.1s', () => {
    const g = stepGrade(newGrade(3, 2), { throttle: 0.5, sand: false }, 'road', 'patrick', 10);
    expect(g.time).toBeCloseTo(0.1, 10);
  });

  it('stepGrade does not mutate its input', () => {
    const g = newGrade(3, 2);
    const before = JSON.stringify(g);
    stepGrade(g, { throttle: 1, sand: true }, 'bullet', 'patrick', DT);
    expect(JSON.stringify(g)).toBe(before);
  });

  it('autoDrive reaches the summit for every loco/driver with default sand 2 across 50 seeds', () => {
    const rates: Record<string, number> = {};
    for (const loco of LOCO_ORDER) {
      for (const driver of DRIVER_ORDER) {
        let ok = 0;
        for (let seed = 0; seed < 50; seed++) if (autoDrive(seed, 2, loco, driver).status === 'summit') ok++;
        rates[`${loco}/${driver}`] = ok / 50;
      }
    }
    for (const r of Object.values(rates)) expect(r).toBe(1);
  });

  it('autoDrive is deterministic', () => {
    expect(autoDrive(77, 2, 'bullet', 'matthew')).toEqual(autoDrive(77, 2, 'bullet', 'matthew'));
  });

  it('climbResult summarizes and rounds slip time', () => {
    const g: GradeState = { ...newGrade(1, 2), slips: 3, slipTime: 1.2345, sandUsed: 1, status: 'summit' };
    expect(climbResult(g)).toEqual({ slips: 3, slipTime: 1.2, sandUsed: 1, summit: true });
  });
});
