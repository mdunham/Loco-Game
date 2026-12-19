// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SANDBOX_NET as net } from '../src/content/sandboxSetup';
import { newSandbox, playerTrain, stepSandbox, type SandboxState } from '../src/sim/sandbox/physics';
import { MemoryStore } from '../src/save/storage';
import { loadControlMode, newPedals, saveControlMode, simpleControls, type Pedals } from '../src/ui/simpleDrive';

const drive = (s0: SandboxState, pedals: Partial<Pedals>, seconds: number, hasDynamic: boolean) => {
  let s = s0;
  let p = { ...newPedals(), ...pedals };
  let slipping = false;
  for (let t = 0; t < seconds; t += 1 / 30) {
    const r = simpleControls(p, 1 / 30, { speed: playerTrain(s).speed, hasDynamic, slipping });
    p = r.pedals;
    const step = stepSandbox(net, s, r.controls, 1 / 30);
    s = step.state;
    slipping = step.events.slipping;
  }
  return { s, p };
};

describe('simple controls', () => {
  it('holds the train when stopped and nothing is pressed', () => {
    const r = simpleControls(newPedals(), 0.1, { speed: 0, hasDynamic: true, slipping: false });
    expect(r.controls.indep).toBe(1);
    expect(r.controls.notch).toBe(0);
  });

  it('gas builds power gradually and lets go when released', () => {
    let p = { ...newPedals(), gas: true };
    const first = simpleControls(p, 0.1, { speed: 0, hasDynamic: false, slipping: false });
    expect(first.controls.notch).toBe(1);
    expect(first.controls.indep).toBe(0);
    p = first.pedals;
    for (let i = 0; i < 40; i++) p = simpleControls(p, 0.1, { speed: 5, hasDynamic: false, slipping: false }).pedals;
    expect(simpleControls(p, 0.1, { speed: 5, hasDynamic: false, slipping: false }).controls.notch).toBe(8);
    expect(simpleControls({ ...p, gas: false }, 0.1, { speed: 5, hasDynamic: false, slipping: false }).controls.notch).toBe(0);
  });

  it('brake beats gas, and blends dynamic and air braking at speed on engines that have it', () => {
    const p = { ...newPedals(), gas: true, brake: true, brakeLevel: 1 };
    const withDyn = simpleControls(p, 0.1, { speed: 15, hasDynamic: true, slipping: false }).controls;
    expect(withDyn.notch).toBe(0);
    expect(withDyn.dynamic).toBe(1);
    expect(withDyn.trainBrake).toBeCloseTo(0.5);
    const noDyn = simpleControls(p, 0.1, { speed: 15, hasDynamic: false, slipping: false }).controls;
    expect(noDyn.dynamic).toBe(0);
    expect(noDyn.trainBrake).toBeCloseTo(0.75);
  });

  it('sands automatically while slipping and sets the reverser from the direction toggle', () => {
    const c = simpleControls({ ...newPedals(-1), gas: true }, 0.1, { speed: 0, hasDynamic: false, slipping: true }).controls;
    expect(c.sand).toBe(true);
    expect(c.reverser).toBe(-1);
  });

  it('drives a real train: go, then brake to a stand and hold', () => {
    const start = newSandbox('road', { edge: 'm3', s: 30, dir: 1 }, []);
    const moving = drive(start, { gas: true }, 15, true);
    expect(playerTrain(moving.s).speed).toBeGreaterThan(5);
    const stopped = drive(moving.s, { gas: false, brake: true }, 60, true);
    expect(playerTrain(stopped.s).speed).toBe(0);
    const held = drive(stopped.s, {}, 10, true);
    expect(playerTrain(held.s).speed).toBe(0);
  });

  it('remembers the choice', () => {
    const store = new MemoryStore();
    expect(loadControlMode(store)).toBeNull();
    saveControlMode(store, 'simple');
    expect(loadControlMode(store)).toBe('simple');
  });
});
