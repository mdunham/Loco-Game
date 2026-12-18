import type { Layout } from '../sim/sandbox/network';

const E = 0;
const N = Math.PI / 2;
const W = Math.PI;
const S = (3 * Math.PI) / 2;

/**
 * The sandbox railroad (~3.5 km): a graded main loop with a passing siding at
 * the station, a three-track yard off the west side, and a steep branch up to
 * the quarry. Elevations are rail-head metres; the loop climbs ~2.7% on the
 * east side to a summit on the north side.
 */
export const SANDBOX_LAYOUT: Layout = {
  nodes: [
    // Main loop
    { id: 'M1', x: -300, z: 250, y: 0, heading: E },
    { id: 'P1', x: -200, z: 250, y: 0, heading: E },
    { id: 'M2', x: 0, z: 250, y: 0, heading: E, label: 'Ember Tank' },
    { id: 'P2', x: 200, z: 250, y: 0, heading: E },
    { id: 'M3', x: 300, z: 250, y: 0, heading: E },
    { id: 'M4', x: 400, z: 150, y: 2, heading: N },
    { id: 'M5', x: 400, z: -150, y: 10, heading: N },
    { id: 'M6', x: 300, z: -250, y: 12, heading: W },
    { id: 'Q0', x: 150, z: -250, y: 13, heading: W },
    { id: 'M7', x: 0, z: -250, y: 14, heading: W, label: 'Summit' },
    { id: 'M8', x: -300, z: -250, y: 12, heading: W },
    { id: 'M9', x: -400, z: -150, y: 10, heading: S },
    { id: 'Y0', x: -400, z: -60, y: 7, heading: S },
    { id: 'M10', x: -400, z: 150, y: 2, heading: S },
    // Passing siding (outside the loop, south)
    { id: 'SD1', x: -110, z: 256, y: 0, heading: E },
    { id: 'SD2', x: 110, z: 256, y: 0, heading: E },
    // Yard
    { id: 'YA', x: -385, z: -5, y: 5, heading: S },
    { id: 'T1', x: -385, z: 135, y: 5, heading: S, label: 'Yard 1' },
    { id: 'YB', x: -372, z: 35, y: 5, heading: S },
    { id: 'T2', x: -372, z: 135, y: 5, heading: S, label: 'Yard 2' },
    { id: 'T3', x: -359, z: 135, y: 5, heading: S, label: 'Yard 3' },
    // Quarry branch
    { id: 'Q1', x: 20, z: -330, y: 17, heading: (3 * Math.PI) / 4 },
    { id: 'Q2', x: -110, z: -420, y: 21, heading: W },
    { id: 'Q3', x: -250, z: -420, y: 21, heading: W, label: 'Quarry' },
  ],
  edges: [
    { id: 'm1', a: 'M1', aSide: 'fwd', b: 'P1', bSide: 'back' },
    { id: 'm2', a: 'P1', aSide: 'fwd', b: 'M2', bSide: 'back' },
    { id: 'm3', a: 'M2', aSide: 'fwd', b: 'P2', bSide: 'back' },
    { id: 'm4', a: 'P2', aSide: 'fwd', b: 'M3', bSide: 'back' },
    { id: 'm5', a: 'M3', aSide: 'fwd', b: 'M4', bSide: 'back' },
    { id: 'm6', a: 'M4', aSide: 'fwd', b: 'M5', bSide: 'back' },
    { id: 'm7', a: 'M5', aSide: 'fwd', b: 'M6', bSide: 'back' },
    { id: 'm8', a: 'M6', aSide: 'fwd', b: 'Q0', bSide: 'back' },
    { id: 'm9', a: 'Q0', aSide: 'fwd', b: 'M7', bSide: 'back' },
    { id: 'm10', a: 'M7', aSide: 'fwd', b: 'M8', bSide: 'back' },
    { id: 'm11', a: 'M8', aSide: 'fwd', b: 'M9', bSide: 'back' },
    { id: 'm12', a: 'M9', aSide: 'fwd', b: 'Y0', bSide: 'back' },
    { id: 'm13', a: 'Y0', aSide: 'fwd', b: 'M10', bSide: 'back' },
    { id: 'm14', a: 'M10', aSide: 'fwd', b: 'M1', bSide: 'back' },
    // Passing siding
    { id: 's1', a: 'P1', aSide: 'fwd', b: 'SD1', bSide: 'back', bend: 0.3 },
    { id: 's2', a: 'SD1', aSide: 'fwd', b: 'SD2', bSide: 'back' },
    { id: 's3', a: 'SD2', aSide: 'fwd', b: 'P2', bSide: 'back', bend: 0.3 },
    // Yard
    { id: 'y1', a: 'Y0', aSide: 'fwd', b: 'YA', bSide: 'back', bend: 0.3 },
    { id: 'y2', a: 'YA', aSide: 'fwd', b: 'T1', bSide: 'back' },
    { id: 'y3', a: 'YA', aSide: 'fwd', b: 'YB', bSide: 'back', bend: 0.3 },
    { id: 'y4', a: 'YB', aSide: 'fwd', b: 'T2', bSide: 'back' },
    { id: 'y5', a: 'YB', aSide: 'fwd', b: 'T3', bSide: 'back', bend: 0.3 },
    // Quarry branch
    { id: 'q1', a: 'Q0', aSide: 'fwd', b: 'Q1', bSide: 'back' },
    { id: 'q2', a: 'Q1', aSide: 'fwd', b: 'Q2', bSide: 'back' },
    { id: 'q3', a: 'Q2', aSide: 'fwd', b: 'Q3', bSide: 'back' },
  ],
};

/** Player-facing names for each switch's two diverging legs [normal, reverse], in layout edge order. */
export const SWITCH_NAMES: Record<string, { name: string; legs: [string, string] }> = {
  P1: { name: 'Ember Tank west', legs: ['Main line', 'Passing siding'] },
  P2: { name: 'Ember Tank east', legs: ['Main line', 'Passing siding'] },
  Y0: { name: 'Yard throat', legs: ['Main line', 'Yard'] },
  YA: { name: 'Yard ladder 1', legs: ['Yard 1', 'Yards 2-3'] },
  YB: { name: 'Yard ladder 2', legs: ['Yard 2', 'Yard 3'] },
  Q0: { name: 'Quarry junction', legs: ['Main line', 'Quarry branch'] },
};
