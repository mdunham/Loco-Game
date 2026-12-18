import { afterEach, describe, expect, it, vi } from 'vitest';

class FakeParam { value = 0; setTargetAtTime() {} }
class FakeNode { gain = new FakeParam(); threshold = new FakeParam(); knee = new FakeParam(); ratio = new FakeParam(); attack = new FakeParam(); release = new FakeParam(); delayTime = new FakeParam(); frequency = new FakeParam(); type = ''; connect(n: unknown) { return n; } disconnect() {} }
class FakeContext {
  static last: FakeContext | null = null;
  state: AudioContextState = 'suspended';
  currentTime = 0;
  sampleRate = 48000;
  destination = new FakeNode();
  resume = vi.fn(() => { this.state = 'running'; return Promise.resolve(); });
  suspend = vi.fn(() => Promise.resolve());
  started = 0;
  constructor() { FakeContext.last = this; }
  createGain() { return new FakeNode(); }
  createDynamicsCompressor() { return new FakeNode(); }
  createDelay() { return new FakeNode(); }
  createBiquadFilter() { return new FakeNode(); }
  createBuffer() { return {}; }
  createBufferSource() { return { buffer: null, connect: () => {}, start: () => { this.started++; } }; }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('audio unlock (iPhone)', () => {
  it('resumes on touchend, the gesture iOS actually counts, and primes one silent sample', async () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const { bus } = await import('../src/audio/context');
    bus();
    const ac = FakeContext.last!;
    ac.state = 'suspended';
    ac.resume.mockClear();
    window.dispatchEvent(new Event('touchend'));
    expect(ac.resume).toHaveBeenCalled();
    expect(ac.started).toBe(1);
    window.dispatchEvent(new Event('click'));
    expect(ac.started).toBe(1);
  });

  it('resumes again after iOS interrupts audio (calls, lock screen)', async () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const { bus } = await import('../src/audio/context');
    bus();
    const ac = FakeContext.last!;
    window.dispatchEvent(new Event('pointerup'));
    ac.state = 'interrupted' as AudioContextState;
    ac.resume.mockClear();
    window.dispatchEvent(new Event('pointerup'));
    expect(ac.resume).toHaveBeenCalledTimes(1);
  });

  it('asks for the playback audio session so the silent switch does not mute the game', async () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const session = { type: 'auto' };
    Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true });
    const { unlockAudio } = await import('../src/audio/context');
    unlockAudio();
    expect(session.type).toBe('playback');
    delete (navigator as unknown as Record<string, unknown>).audioSession;
  });

  it('does nothing where Web Audio is missing', async () => {
    const { unlockAudio, audioState } = await import('../src/audio/context');
    expect(() => unlockAudio()).not.toThrow();
    expect(audioState()).toBe('not-started');
  });
});
