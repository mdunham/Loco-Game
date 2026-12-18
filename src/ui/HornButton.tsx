import { useCallback, useEffect, useRef, useState } from 'react';
import { startHorn, type HornId, type HornVoice } from '../audio/horns';

/**
 * Press-and-hold horn. Sustains while held; stops on release, pointer cancel,
 * leaving the button, losing pointer capture, window blur or tab hide.
 * Space bar also sounds it while the button is mounted.
 */
export function HornButton({ horn, label = 'Horn', keyboard = true }: { horn: HornId; label?: string; keyboard?: boolean }) {
  const voice = useRef<HornVoice | null>(null);
  const [on, setOn] = useState(false);

  const stop = useCallback(() => {
    voice.current?.stop();
    voice.current = null;
    setOn(false);
  }, []);
  const start = useCallback(() => {
    if (voice.current) return;
    voice.current = startHorn(horn);
    setOn(true);
  }, [horn]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) stop();
    };
    const down = (e: KeyboardEvent) => {
      if (keyboard && e.code === 'Space' && !e.repeat && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        start();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') stop();
    };
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      stop();
    };
  }, [start, stop, keyboard]);

  // Changing locomotive mid-blast stops the old horn.
  useEffect(() => stop, [horn, stop]);

  return (
    <button
      type="button"
      className={`btn horn ${on ? 'active' : ''}`}
      aria-pressed={on}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') start();
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter') stop();
      }}
    >
      📯 {label}
    </button>
  );
}
