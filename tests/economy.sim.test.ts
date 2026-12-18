// @vitest-environment node
/**
 * Economy simulator: plays >10,000 seeded campaign runs with the player-bot in
 * tests/strategy.ts and checks loose balance targets, so a content change that
 * breaks the economy shows up as a failing test.
 *
 *   npm run sim:economy                      # run + assert
 *   ECONOMY_DOC=1 npm run sim:economy        # also rewrite the tables in docs/ECONOMY_BALANCING.md
 *
 * Seed scheme: run i of every combo uses seedFromString(`loco-econ-v1:${i}`),
 * i = 0..SEEDS_PER_COMBO-1. Every story × loco × driver × strategy combo sees the
 * SAME seeds (common random numbers), so differences between combos come from
 * the combo, not from luck of the draw.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { DRIVER_ORDER } from '../src/content/drivers';
import { LOCO_ORDER } from '../src/content/locomotives';
import { PACE_ORDER } from '../src/content/pace';
import { STORIES, STORY_ORDER } from '../src/content/stories';
import type { DriverId, LocoId, PaceId, StoryId } from '../src/content/types';
import { seedFromString } from '../src/sim/rng';
import { playRun, STRATEGIES, type PlayResult, type StrategyId } from './strategy';

export const SEEDS_PER_COMBO = 105;
const PACE_SEEDS = 105;
export const SEED_SCHEME = 'seedFromString(`loco-econ-v1:${i}`) for i = 0..104, shared by every combo';
const seedFor = (i: number) => seedFromString(`loco-econ-v1:${i}`);

interface Row extends PlayResult {
  story: StoryId;
  loco: LocoId;
  driver: DriverId;
  strategy: StrategyId;
}

interface PaceRow extends PlayResult {
  pace: PaceId;
  loco: LocoId;
}

// ---------------------------------------------------------------- stats helpers

const quantile = (xs: number[], q: number): number => {
  if (xs.length === 0) return NaN;
  const a = xs.slice().sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))]!;
};
const median = (xs: number[]) => quantile(xs, 0.5);
const ok = (rs: readonly PlayResult[]) => rs.filter((r) => r.result === 'success');
const rate = (rs: readonly PlayResult[]) => (rs.length ? ok(rs).length / rs.length : NaN);
const pct = (x: number) => (Number.isNaN(x) ? '–' : `${(x * 100).toFixed(1)}%`);
const money = (x: number) => (Number.isNaN(x) ? '–' : `$${Math.round(x)}`);
const num = (x: number, d = 1) => (Number.isNaN(x) ? '–' : x.toFixed(d));

function summary(rs: readonly PlayResult[]) {
  const s = ok(rs);
  const cash = s.map((r) => r.cash);
  return {
    n: rs.length,
    completion: rate(rs),
    cashP10: quantile(cash, 0.1),
    cashMedian: median(cash),
    cashP90: quantile(cash, 0.9),
    days: median(s.map((r) => r.day)),
    score: median(s.map((r) => r.score)),
    events: median(rs.map((r) => r.eventsSeen)),
  };
}

const HEAD = '| Group | Runs | Completion | Cash p10 | Cash median | Cash p90 | Median days | Median score | Events/run |';
const RULE = '|---|---:|---:|---:|---:|---:|---:|---:|---:|';
function tableRow(label: string, rs: readonly PlayResult[]): string {
  const m = summary(rs);
  return `| ${label} | ${m.n} | ${pct(m.completion)} | ${money(m.cashP10)} | ${money(m.cashMedian)} | ${money(m.cashP90)} | ${num(m.days)} | ${num(m.score, 0)} | ${num(m.events, 0)} |`;
}

function causeTable(rs: readonly PlayResult[]): string[] {
  const failed = rs.filter((r) => r.result !== 'success');
  const counts = new Map<string, number>();
  for (const r of failed) counts.set(r.cause ?? r.result, (counts.get(r.cause ?? r.result) ?? 0) + 1);
  const lines = ['| Cause | Runs | % of all runs | % of failures |', '|---|---:|---:|---:|'];
  for (const [cause, n] of [...counts].sort((a, b) => b[1] - a[1])) {
    lines.push(`| ${cause} | ${n} | ${pct(n / rs.length)} | ${pct(n / failed.length)} |`);
  }
  return lines;
}

function matrix(rows: readonly Row[], rowKeys: readonly string[], rowOf: (r: Row) => string): string[] {
  const head = `| | ${STRATEGIES.join(' | ')} |`;
  const rule = `|---|${STRATEGIES.map(() => '---:').join('|')}|`;
  const out = [head, rule];
  for (const k of rowKeys) {
    const cells = STRATEGIES.map((st) => {
      const rs = rows.filter((r) => rowOf(r) === k && r.strategy === st);
      const m = summary(rs);
      return `${pct(m.completion)} · ${money(m.cashMedian)} · ${num(m.days)}d`;
    });
    out.push(`| ${k} | ${cells.join(' | ')} |`);
  }
  return out;
}

// ---------------------------------------------------------------- the simulation

let rows: Row[] = [];
let paceRows: PaceRow[] = [];
let elapsedMs = 0;

const by = <K extends keyof Row>(key: K, value: Row[K]) => rows.filter((r) => r[key] === value);
const where = (f: Partial<Pick<Row, 'story' | 'loco' | 'driver' | 'strategy'>>) =>
  rows.filter((r) => (Object.keys(f) as (keyof typeof f)[]).every((k) => r[k] === f[k]));
const nonMidnight = () => rows.filter((r) => r.story !== 'midnight');

beforeAll(() => {
  const t0 = Date.now();
  const out: Row[] = [];
  for (const story of STORY_ORDER)
    for (const loco of LOCO_ORDER)
      for (const driver of DRIVER_ORDER)
        for (const strategy of STRATEGIES)
          for (let i = 0; i < SEEDS_PER_COMBO; i++) out.push({ ...playRun(seedFor(i), story, loco, driver, strategy), story, loco, driver, strategy });
  rows = out;
  // Pace experiment: the balanced bot on Frontier, pace forced.
  const pr: PaceRow[] = [];
  for (const pace of PACE_ORDER)
    for (const loco of LOCO_ORDER)
      for (const driver of DRIVER_ORDER)
        for (let i = 0; i < PACE_SEEDS; i++) pr.push({ ...playRun(seedFor(i), 'frontier', loco, driver, 'balanced', { pace }), pace, loco });
  paceRows = pr;
  elapsedMs = Date.now() - t0;
}, 120_000);

describe('economy simulator', () => {
  it('plays at least 10,000 complete runs with no stuck bots', () => {
    expect(rows.length).toBeGreaterThanOrEqual(10_000);
    expect(rows.filter((r) => r.result === 'timeout')).toHaveLength(0);
  });

  it('balanced play completes most non-Midnight runs, but not trivially every story', () => {
    for (const story of STORY_ORDER.filter((s) => s !== 'midnight')) {
      const c = rate(where({ story, strategy: 'balanced' }));
      expect(c, story).toBeGreaterThanOrEqual(0.85);
      expect(c, story).toBeLessThanOrEqual(1);
    }
    // At least one non-Midnight story must actually be losable for a balanced player.
    expect(Math.min(...['frontier', 'silver', 'homestead'].map((story) => rate(where({ story: story as StoryId, strategy: 'balanced' }))))).toBeLessThan(0.99);
  });

  it('cautious play is about as safe as balanced; reckless play is meaningfully riskier', () => {
    for (const story of STORY_ORDER.filter((s) => s !== 'midnight')) {
      const balanced = rate(where({ story, strategy: 'balanced' }));
      expect(rate(where({ story, strategy: 'cautious' })), story).toBeGreaterThanOrEqual(balanced - 0.06);
      expect(rate(where({ story, strategy: 'reckless' })), story).toBeLessThanOrEqual(balanced - 0.08);
    }
    expect(rate(by('strategy', 'reckless'))).toBeLessThanOrEqual(rate(by('strategy', 'balanced')) - 0.15);
  });

  it('stories differ: Midnight is hardest, Silver is richer but riskier, Homestead is gentler', () => {
    const bal = (story: StoryId) => where({ story, strategy: 'balanced' });
    expect(rate(bal('midnight'))).toBeLessThanOrEqual(rate(bal('frontier')) - 0.08);
    expect(rate(by('story', 'midnight'))).toBeLessThan(rate(by('story', 'frontier')));
    expect(rate(bal('silver'))).toBeLessThanOrEqual(rate(bal('frontier')));
    expect(rate(where({ story: 'silver', strategy: 'reckless' }))).toBeLessThan(rate(where({ story: 'frontier', strategy: 'reckless' })));
    expect(summary(bal('silver')).cashMedian).toBeGreaterThan(summary(bal('frontier')).cashMedian);
    expect(rate(where({ story: 'homestead', strategy: 'reckless' }))).toBeGreaterThan(rate(where({ story: 'frontier', strategy: 'reckless' })));
  });

  it('no strategy × loco combo is a guaranteed win or a guaranteed loss', () => {
    for (const loco of LOCO_ORDER)
      for (const strategy of STRATEGIES) {
        const c = rate(where({ loco, strategy }));
        expect(c, `${loco}/${strategy}`).toBeGreaterThan(0.05);
        expect(c, `${loco}/${strategy}`).toBeLessThan(1);
      }
  });

  it('every locomotive is viable with a distinct trade-off', () => {
    const bal = nonMidnight().filter((r) => r.strategy === 'balanced');
    const m = (loco: LocoId) => summary(bal.filter((r) => r.loco === loco));
    for (const loco of LOCO_ORDER) expect(m(loco).completion, loco).toBeGreaterThanOrEqual(0.9);
    // Kettle slow & cheap, Bullet fast & expensive, Road in between.
    expect(m('kettle').days).toBeGreaterThan(m('road').days);
    expect(m('road').days).toBeGreaterThan(m('bullet').days);
    expect(m('kettle').cashMedian).toBeGreaterThan(m('road').cashMedian);
    expect(m('road').cashMedian).toBeGreaterThan(m('bullet').cashMedian);
    // Scores within 15% of each other: speed and thrift are both worth something.
    const scores = LOCO_ORDER.map((l) => m(l).score);
    expect(Math.min(...scores) / Math.max(...scores)).toBeGreaterThan(0.85);
    // Bullet is the fragile one: reckless driving hurts it more than it hurts the Road.
    expect(rate(where({ loco: 'bullet', strategy: 'reckless' }))).toBeLessThan(rate(where({ loco: 'road', strategy: 'reckless' })) + 0.05);
  });

  it('pace choice matters: easy is slower, hard is faster but costs money and safety', () => {
    const m = (pace: PaceId) => summary(paceRows.filter((r) => r.pace === pace));
    expect(m('easy').days).toBeGreaterThan(m('steady').days + 2);
    expect(m('steady').days).toBeGreaterThan(m('hard').days + 1.5);
    expect(m('hard').cashMedian).toBeLessThan(m('steady').cashMedian);
    expect(m('hard').completion).toBeLessThan(m('easy').completion);
  });

  it('drivers are balanced against each other', () => {
    expect(Math.abs(rate(by('driver', 'patrick')) - rate(by('driver', 'matthew')))).toBeLessThan(0.06);
  });

  it('the economy does not snowball: successful balanced runs end with less than they started with', () => {
    for (const story of STORY_ORDER) {
      const m = summary(where({ story, strategy: 'balanced' }));
      expect(m.cashMedian, story).toBeLessThan(STORIES[story].startCash);
      expect(m.cashP90, story).toBeLessThan(STORIES[story].startCash * 1.25);
      expect(m.cashMedian, story).toBeGreaterThan(STORIES[story].deliveryPay); // not always arriving broke
    }
  });

  it('writes the balancing tables when ECONOMY_DOC=1', async () => {
    const env = (globalThis as unknown as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
    const report = renderReport();
    expect(report).toContain('Completion');
    if (env.ECONOMY_DOC !== '1') return;
    const spec = 'node:fs';
    const fs = (await import(/* @vite-ignore */ spec)) as {
      existsSync(p: URL): boolean;
      readFileSync(p: URL, enc: 'utf8'): string;
      writeFileSync(p: URL, data: string): void;
    };
    const file = new URL('../docs/ECONOMY_BALANCING.md', import.meta.url);
    const BEGIN = '<!-- SIM:BEGIN (generated by tests/economy.sim.test.ts, do not edit by hand) -->';
    const END = '<!-- SIM:END -->';
    const block = `${BEGIN}\n${report}\n${END}`;
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '# Economy balancing\n\n';
    const a = current.indexOf('<!-- SIM:BEGIN');
    const b = current.indexOf(END);
    const next = a >= 0 && b > a ? current.slice(0, a) + block + current.slice(b + END.length) : `${current.trimEnd()}\n\n${block}\n`;
    fs.writeFileSync(file, next);
  });
});

// ---------------------------------------------------------------- report

function renderReport(): string {
  const L: string[] = [];
  const date = new Date().toISOString().slice(0, 10);
  L.push(`### Simulation results (${date})`, '');
  L.push(
    `${rows.length.toLocaleString('en-US')} campaign runs = ${STORY_ORDER.length} stories × ${LOCO_ORDER.length} locos × ${DRIVER_ORDER.length} drivers × ${STRATEGIES.length} strategies × ${SEEDS_PER_COMBO} seeds,`,
    `plus ${paceRows.length.toLocaleString('en-US')} pace-experiment runs. Seeds: ${SEED_SCHEME} (common random numbers).`,
    `Simulated in ${(elapsedMs / 1000).toFixed(1)} s. Cash/days/score columns are over successful runs only; cash includes the final delivery pay.`,
    '',
  );
  L.push('#### Overall', '', HEAD, RULE, tableRow('All runs', rows), '');
  L.push('#### By story', '', HEAD, RULE, ...STORY_ORDER.map((s) => tableRow(`${s} (start $${STORIES[s].startCash})`, by('story', s))), '');
  L.push('#### By strategy', '', HEAD, RULE, ...STRATEGIES.map((s) => tableRow(s, by('strategy', s))), '');
  L.push('#### By locomotive (non-Midnight, balanced)', '', HEAD, RULE,
    ...LOCO_ORDER.map((l) => tableRow(l, nonMidnight().filter((r) => r.loco === l && r.strategy === 'balanced'))), '');
  L.push('#### By locomotive (all runs)', '', HEAD, RULE, ...LOCO_ORDER.map((l) => tableRow(l, by('loco', l))), '');
  L.push('#### By driver', '', HEAD, RULE, ...DRIVER_ORDER.map((d) => tableRow(d, by('driver', d))), '');
  L.push('#### Story × strategy (completion · median cash · median days)', '', ...matrix(rows, STORY_ORDER, (r) => r.story), '');
  L.push('#### Loco × strategy, non-Midnight (completion · median cash · median days)', '', ...matrix(nonMidnight(), LOCO_ORDER, (r) => r.loco), '');
  L.push('#### Loco × strategy, Midnight only', '', ...matrix(rows.filter((r) => r.story === 'midnight'), LOCO_ORDER, (r) => r.loco), '');
  L.push('#### Story × loco, balanced (completion · median cash · median days)', '');
  L.push(`| | ${LOCO_ORDER.join(' | ')} |`, `|---|${LOCO_ORDER.map(() => '---:').join('|')}|`);
  for (const s of STORY_ORDER) {
    const cells = LOCO_ORDER.map((l) => {
      const m = summary(where({ story: s, loco: l, strategy: 'balanced' }));
      return `${pct(m.completion)} · ${money(m.cashMedian)} · ${num(m.days)}d`;
    });
    L.push(`| ${s} | ${cells.join(' | ')} |`);
  }
  L.push('');
  L.push('#### Pace experiment (balanced bot on Frontier, pace forced)', '', HEAD, RULE,
    ...PACE_ORDER.map((p) => tableRow(p, paceRows.filter((r) => r.pace === p))), '');
  L.push('#### Failure causes (all runs)', '', ...causeTable(rows), '');
  for (const st of STRATEGIES) L.push(`#### Failure causes: ${st}`, '', ...causeTable(by('strategy', st)), '');
  const grade = rows.filter((r) => r.crisis !== null);
  const crisisCount = (k: string) => grade.filter((r) => r.crisis === k).length;
  L.push('#### Switchback grade handling (runs that reached it)', '',
    `climb ${crisisCount('climb')} · double ${crisisCount('double')} · helper ${crisisCount('helper')} · ` +
    `runs needing a 2nd climb attempt ${grade.filter((r) => r.climbAttempts > 1).length} · rescue drops bought ${rows.reduce((a, r) => a + r.rescues, 0)}`, '');
  return L.join('\n');
}
