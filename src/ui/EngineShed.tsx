import { ENGINES, ENGINE_ORDER, engineRatings, type EngineId } from '../content/engines';
import { HornButton } from './HornButton';

const FAMILY_LABEL = { steam: 'Steam', diesel: 'Diesel', electric: 'Electric' } as const;

/** A small side-on drawing of each engine (cheap SVG, so the shed opens instantly). */
export function EngineIcon({ id }: { id: EngineId }) {
  const e = ENGINES[id];
  const { body, trim, cab } = e.colors;
  const wheel = (cx: number, r: number, key: string) => <circle key={key} cx={cx} cy={36 - r} r={r} fill="#222" stroke={trim} strokeWidth={1.2} />;
  let shape: React.ReactNode;
  switch (id) {
    case 'kettle':
      shape = <>
        <rect x={22} y={12} width={38} height={14} rx={7} fill={body} />
        <rect x={56} y={4} width={5} height={10} fill="#222" />
        <rect x={8} y={8} width={16} height={20} fill={cab} />
        <rect x={6} y={6} width={20} height={3} fill="#222" />
        {[28, 40, 52].map((x) => wheel(x, 6, String(x)))}{wheel(14, 4, 't')}
      </>;
      break;
    case 'mogul':
      shape = <>
        <rect x={2} y={12} width={26} height={16} fill={body} /><rect x={2} y={14} width={26} height={2} fill={trim} />
        <rect x={42} y={12} width={42} height={14} rx={7} fill={body} />
        <rect x={78} y={3} width={5} height={11} fill="#222" />
        <rect x={30} y={7} width={14} height={21} fill={cab} />
        {[50, 60, 70].map((x) => wheel(x, 6, String(x)))}{wheel(80, 3.5, 'p')}{[7, 13, 18, 24].map((x) => wheel(x, 3.5, `t${x}`))}
      </>;
      break;
    case 'switcher':
      shape = <>
        <rect x={6} y={8} width={22} height={22} fill={cab} /><rect x={9} y={11} width={16} height={6} fill="#18202a" />
        <rect x={28} y={14} width={52} height={16} fill={body} /><rect x={28} y={24} width={52} height={2} fill={trim} />
        <rect x={4} y={29} width={80} height={3} fill="#222" />
        {[14, 24, 64, 74].map((x) => wheel(x, 4, String(x)))}
      </>;
      break;
    case 'road':
      shape = <>
        <rect x={8} y={14} width={46} height={15} fill={body} />
        <rect x={54} y={8} width={14} height={21} fill={cab} /><rect x={56} y={11} width={10} height={6} fill="#18202a" />
        <rect x={68} y={16} width={14} height={13} fill={body} />
        <rect x={4} y={29} width={80} height={3} fill="#222" />
        {[14, 24, 64, 74].map((x) => wheel(x, 4, String(x)))}
      </>;
      break;
    case 'streamliner':
      shape = <>
        <path d="M4 10 H62 Q88 12 88 30 H4 Z" fill={body} />
        <rect x={4} y={22} width={80} height={3} fill={trim} />
        <path d="M70 13 Q80 15 83 21 L72 21 Z" fill="#18202a" />
        {[10, 16, 22, 64, 70, 76].map((x) => wheel(x, 3.5, String(x)))}
      </>;
      break;
    case 'hauler':
      shape = <>
        <rect x={2} y={12} width={62} height={17} fill={body} />
        <rect x={64} y={6} width={14} height={23} fill={cab} /><rect x={67} y={9} width={10} height={6} fill="#18202a" />
        <path d="M78 16 H88 V29 H78 Z" fill={body} />
        <rect x={2} y={28} width={86} height={3} fill={trim} />
        {[8, 15, 22, 66, 73, 80].map((x) => wheel(x, 3.8, String(x)))}
      </>;
      break;
    case 'heavy':
      shape = <>
        <rect x={2} y={8} width={14} height={21} fill={body} />
        <path d="M2 8 L5 4 H13 L16 8 Z" fill="#2a2d31" />
        <rect x={16} y={12} width={46} height={17} fill={body} />
        <rect x={30} y={10} width={5} height={2} fill="#111" />
        <rect x={62} y={5} width={14} height={24} fill={cab} /><rect x={65} y={8} width={10} height={6} fill="#18202a" />
        <path d="M76 15 H86 L88 18 V29 H76 Z" fill={body} />
        <rect x={2} y={23} width={86} height={2} fill={trim} />
        <rect x={2} y={28} width={86} height={2} fill="#e8c547" />
        {[7, 14, 21, 66, 73, 80].map((x) => wheel(x, 4, String(x)))}
      </>;
      break;
    case 'electric':
      shape = <>
        <rect x={6} y={10} width={76} height={20} fill={body} /><rect x={6} y={22} width={76} height={2} fill={trim} />
        <rect x={6} y={13} width={5} height={6} fill="#18202a" /><rect x={77} y={13} width={5} height={6} fill="#18202a" />
        <path d="M22 10 L28 2 L34 10 M58 10 L64 2 L70 10" stroke="#555" strokeWidth={1.5} fill="none" />
        {[12, 20, 40, 48, 68, 76].map((x) => wheel(x, 3.8, String(x)))}
      </>;
      break;
    case 'bullet':
      shape = <>
        <path d="M4 12 H60 Q86 18 90 30 H4 Z" fill={body} />
        <rect x={4} y={16} width={60} height={4} fill={cab} />
        <rect x={4} y={24} width={74} height={2} fill={trim} />
        <path d="M22 12 L28 4 L34 12" stroke="#555" strokeWidth={1.5} fill="none" />
        {[12, 20, 62, 70].map((x) => wheel(x, 3.4, String(x)))}
      </>;
      break;
  }
  return (
    <svg className="engine-icon" viewBox="0 0 92 38" role="img" aria-label={e.name}>
      <rect x={0} y={35} width={92} height={1.5} fill="#8a7a64" />
      {shape}
    </svg>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <i><b style={{ width: `${Math.round(value * 100)}%` }} /></i>
    </div>
  );
}

/**
 * The engine shed: every engine on one screen with a picture, what it's good
 * at, and a horn you can try before you pick it.
 */
export function EngineShed({
  current, canSwap, onPick, onClose,
}: {
  current: EngineId;
  canSwap: boolean;
  onPick: (id: EngineId) => void;
  onClose: () => void;
}) {
  return (
    <div className="shed" role="dialog" aria-modal="true" aria-label="Engine shed">
      <div className="shed-head">
        <h2>Engine shed</h2>
        <button type="button" className="btn small" onClick={onClose}>Close</button>
      </div>
      {!canSwap && <p className="warn small shed-note">Bring the train to a stop to change engines.</p>}
      <div className="shed-grid">
        {ENGINE_ORDER.map((id) => {
          const e = ENGINES[id];
          const r = engineRatings(id);
          const mine = id === current;
          return (
            <div key={id} className={`shed-card ${mine ? 'mine' : ''}`}>
              <EngineIcon id={id} />
              <div className="shed-title">
                <strong>{e.name}</strong>
                <span className={`fam ${e.family}`}>{FAMILY_LABEL[e.family]}</span>
              </div>
              <div className="muted small">{e.era}</div>
              <p className="small shed-blurb">{e.blurb}</p>
              <Bar label="Pull" value={r.pull} />
              <Bar label="Speed" value={r.speed} />
              <Bar label="Grip" value={r.grip} />
              <div className="shed-actions">
                <HornButton horn={e.horn} label="Try horn" keyboard={false} />
                <button type="button" className="btn primary" disabled={mine || !canSwap} onClick={() => onPick(id)}>
                  {mine ? 'Driving' : 'Drive'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
