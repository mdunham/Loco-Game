import { DEPOTS } from '../content/route';
import { STORIES } from '../content/stories';
import { useGame } from '../state/store';

export function Title() {
  const { go, run, profile } = useGame();
  const active = run && !run.outcome ? run : null;
  const ended = run?.outcome ? run : null;
  return (
    <div className="screen title">
      <div className="hero">
        <img src="/icon.svg" alt="" className="logo" width={96} height={96} />
        <h1>Loco</h1>
        <p className="tagline">Six depots. Five legs. One railroad west.</p>
      </div>
      <nav className="menu">
        {active && (
          <button type="button" className="btn primary" onClick={() => go('line')}>
            Continue: {STORIES[active.story].name}, day {Math.floor(active.day)} near {DEPOTS[active.depotIndex]!.name}
          </button>
        )}
        {ended && (
          <button type="button" className="btn" onClick={() => go('line')}>
            See last run result
          </button>
        )}
        <button type="button" className={`btn ${active ? '' : 'primary'}`} onClick={() => go('newRun')}>
          {active ? 'Start a new run on The Line' : 'Ride The Line'}
        </button>
        <button type="button" className="btn" onClick={() => go('yard')}>
          The Yard (free drive)
        </button>
        <button type="button" className="btn" onClick={() => go('saves')}>
          Saves & settings
        </button>
      </nav>
      <p className="muted small center">
        {profile.successfulRuns} completed run{profile.successfulRuns === 1 ? '' : 's'} · Progress is saved only in this browser on this device.
      </p>
    </div>
  );
}
