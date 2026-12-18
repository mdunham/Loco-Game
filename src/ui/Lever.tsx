import { useCallback, useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { uiDetent } from '../audio/trainAudio';

const PAD = 16;
const at = (f: number) => `calc(${PAD}px + (100% - ${2 * PAD}px) * ${f.toFixed(4)})`;

export interface LeverStop {
  label: string;
  /** Visual tone for the detent label. */
  tone?: 'danger' | 'power' | 'brake';
}

/**
 * A notched cab lever. Drag the handle (or anywhere on the quadrant) up and
 * down; it snaps to detents with a click and a short vibration. Stops are
 * listed top to bottom. onSelect may refuse a move by returning false.
 */
export function Lever({
  name, hint, stops, index, onSelect, readout, color = 'brass', disabled = false, highlight = false,
}: {
  name: string;
  /** A short "what it does" line under the name. */
  hint?: string;
  /** Pulses the lever while the tutorial points at it. */
  highlight?: boolean;
  stops: LeverStop[];
  index: number;
  onSelect: (index: number) => boolean | void;
  readout: string;
  color?: 'brass' | 'red' | 'steel' | 'black';
  disabled?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const current = useRef(index);
  useEffect(() => {
    current.current = index;
  }, [index]);

  const choose = useCallback((i: number) => {
    const next = Math.max(0, Math.min(stops.length - 1, i));
    if (next === current.current) return;
    if (onSelect(next) === false) return;
    current.current = next;
    uiDetent();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(8);
  }, [onSelect, stops.length]);

  const fromPointer = (e: PointerEvent) => {
    const el = track.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    // The quadrant has PAD px of grab room above the top detent and below the bottom one.
    const f = (e.clientY - r.top - PAD) / Math.max(1, r.height - 2 * PAD);
    choose(Math.round(f * (stops.length - 1)));
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowUp' || e.key === 'PageUp') choose(index - 1);
    else if (e.key === 'ArrowDown' || e.key === 'PageDown') choose(index + 1);
    else if (e.key === 'Home') choose(0);
    else if (e.key === 'End') choose(stops.length - 1);
    else return;
    e.preventDefault();
  };

  const frac = stops.length > 1 ? index / (stops.length - 1) : 0;
  const stop = stops[index];
  return (
    <div className={`lever lever-${color} ${disabled ? 'disabled' : ''} ${highlight ? 'coach' : ''}`}>
      <div className={`lever-readout ${stop?.tone ?? ''}`}>{readout}</div>
      <div
        ref={track}
        className="lever-quadrant"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={stops.length - 1}
        aria-valuenow={index}
        aria-valuetext={stop?.label}
        aria-disabled={disabled}
        onKeyDown={disabled ? undefined : onKey}
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          fromPointer(e);
        }}
        onPointerMove={(e) => { if (dragging.current) fromPointer(e); }}
        onPointerUp={() => { dragging.current = false; }}
        onPointerCancel={() => { dragging.current = false; }}
        onLostPointerCapture={() => { dragging.current = false; }}
      >
        <div className="lever-slot" />
        {stops.map((s, i) => (
          <span key={i} className={`lever-tick ${s.tone ?? ''} ${i === index ? 'on' : ''}`} style={{ top: at(stops.length > 1 ? i / (stops.length - 1) : 0) }}>
            {s.label}
          </span>
        ))}
        <div className="lever-handle" style={{ top: at(frac) }} aria-hidden="true"><b /></div>
      </div>
      <div className="lever-name">{name}{hint && <small>{hint}</small>}</div>
    </div>
  );
}
