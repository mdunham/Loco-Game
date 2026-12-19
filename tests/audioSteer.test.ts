import { describe, expect, it, vi } from 'vitest';
import { steer } from '../src/audio/context';

function param() {
  return { value: 0, setTargetAtTime: vi.fn() } as unknown as AudioParam & { setTargetAtTime: ReturnType<typeof vi.fn> };
}

describe('steer (audio parameter updates)', () => {
  it('sends a new target only when it has really moved', () => {
    const p = param();
    steer(p, 0, 0, 0.1);
    steer(p, 0, 0.02, 0.1);
    steer(p, 0.0005, 0.04, 0.1);
    expect(p.setTargetAtTime).toHaveBeenCalledTimes(1);
    steer(p, 0.2, 0.06, 0.1);
    expect(p.setTargetAtTime).toHaveBeenCalledTimes(2);
    expect(p.setTargetAtTime).toHaveBeenLastCalledWith(0.2, 0.06, 0.1);
  });

  it('uses a relative step for big values like filter frequencies', () => {
    const p = param();
    steer(p, 1000, 0, 0.1);
    steer(p, 1003, 0.02, 0.1);
    expect(p.setTargetAtTime).toHaveBeenCalledTimes(1);
    steer(p, 1010, 0.04, 0.1);
    expect(p.setTargetAtTime).toHaveBeenCalledTimes(2);
  });

  it('keeps each parameter separate', () => {
    const a = param();
    const b = param();
    steer(a, 0.5, 0, 0.1);
    steer(b, 0.5, 0, 0.1);
    expect(a.setTargetAtTime).toHaveBeenCalledTimes(1);
    expect(b.setTargetAtTime).toHaveBeenCalledTimes(1);
  });
});
