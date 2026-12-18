import { useEffect } from 'react';
import { setMasterVolume } from '../audio/horns';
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
