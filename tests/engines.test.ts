import { describe, expect, it } from 'vitest';
import { HORN_RECIPES, HORN_SAMPLES } from '../src/audio/horns';
import { ENGINES, ENGINE_ORDER, engineRatings } from '../src/content/engines';
import { LOCOMOTIVES, LOCO_ORDER } from '../src/content/locomotives';
import { LOCO_DRIVE, VEHICLES, isLoco } from '../src/content/rollingStock';
import { initialSandbox, SANDBOX_NET } from '../src/content/sandboxSetup';
import { defaultControls, playerTrain, stepSandbox, swapLoco, type SandboxState } from '../src/sim/sandbox/physics';
import { validateSandbox } from '../src/save/sandboxSchema';

const drive = (s: SandboxState, notch: number, seconds: number) => {
  let st = s;
  for (let t = 0; t < seconds; t += 1 / 30) st = stepSandbox(SANDBOX_NET, st, { ...defaultControls(), reverser: 1, notch, indep: 0 }, 1 / 30).state;
  return st;
};

describe('engine roster', () => {
  it('has eight engines, each fully defined', () => {
    expect(ENGINE_ORDER).toHaveLength(8);
    expect(new Set(ENGINE_ORDER).size).toBe(8);
    for (const id of ENGINE_ORDER) {
      const e = ENGINES[id];
      expect(e.id).toBe(id);
      expect(isLoco(id)).toBe(true);
      expect(VEHICLES[id].length).toBe(e.length);
      expect(LOCO_DRIVE[id]).toBe(e.drive);
      expect(HORN_RECIPES[e.horn]).toBeDefined();
      expect(HORN_SAMPLES[e.horn]).toBeDefined();
      const r = engineRatings(id);
      for (const v of Object.values(r)) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps the campaign engines and horns unchanged', () => {
    for (const id of LOCO_ORDER) expect(ENGINES[id].horn).toBe(LOCOMOTIVES[id].horn);
  });

  it('gives every engine a different horn', () => {
    expect(new Set(ENGINE_ORDER.map((id) => ENGINES[id].horn)).size).toBe(8);
  });

  it.each(ENGINE_ORDER)('%s can be swapped in, drives, and saves validly', (id) => {
    const s = swapLoco(initialSandbox('road'), id);
    expect(playerTrain(s).vehicles[0]!.kind).toBe(id);
    expect(validateSandbox(s)).toEqual([]);
    const moved = drive(s, 8, 20);
    expect(playerTrain(moved).speed).toBeGreaterThan(3);
    expect(validateSandbox(moved)).toEqual([]);
  });

  it('the Freight Hauler out-pulls the Kettle', () => {
    expect(ENGINES.hauler.drive.tractiveEffort).toBeGreaterThan(ENGINES.kettle.drive.tractiveEffort * 3);
  });
});
