import { useEffect } from 'react';
import { setMasterVolume } from '../audio/horns';
import { unlockAudio } from '../audio/context';
import { preloadSamples } from '../audio/samples';
import { useGame } from '../state/store';
import { Line } from './Line';
import { NewRun } from './NewRun';
import { Saves } from './Saves';
import { Title } from './Title';
import { UpdateBanner } from './UpdateBanner';
import { Sandbox } from './Sandbox';

export function App() {
  const screen = useGame((s) => s.screen);
  const problems = useGame((s) => s.problems);
  const go = useGame((s) => s.go);
  const volume = useGame((s) => s.profile.settings.volume);
  useEffect(() => setMasterVolume(volume), [volume]);
  // Unlock audio on every gesture (iPhone only counts the END of a touch as one, and
  // re-suspends audio after calls or the lock screen), and start fetching the recorded
  // sounds on the first, so they're ready by the time a horn is pressed.
  useEffect(() => {
    const onGesture = () => {
      unlockAudio();
      void preloadSamples();
    };
    const events = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    for (const e of events) window.addEventListener(e, onGesture, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, onGesture);
    };
  }, []);

  return (
    <>
      <UpdateBanner />
      {problems.length > 0 && screen !== 'saves' && (
        <div className="banner warn" role="alert">
          Some saved data couldn't be read. Nothing was overwritten.{' '}
          <button type="button" className="link" onClick={() => go('saves')}>Review it</button>
        </div>
      )}
      {screen === 'title' && <Title />}
      {screen === 'yard' && <Sandbox />}
      {screen === 'newRun' && <NewRun />}
      {screen === 'line' && <Line />}
      {screen === 'saves' && <Saves />}
    </>
  );
}
