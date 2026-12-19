import type { Layout } from '../sim/sandbox/network';

const E = 0;
const N = Math.PI / 2;
const W = Math.PI;
const S = (3 * Math.PI) / 2;

/**
 * The sandbox railroad (~16 km): a graded main loop with a passing siding at
 * the station, a three-track yard off the west side, a steep branch up to
 * the quarry, the Black Ridge mine branch, the Coldwater line east (run-around
 * loop and grain elevator spur) and the high line west to the Lookout wye and
 * the oil dock. Since v4 the far ends join up: the East line climbs from East
 * junction past Cold storage and the Ironworks district to the north line
 * (Hollis classification yard, Northgate passenger station), which swings
 * south past the power plant into the wye, so every line loops back. The
 * Summit cutoff ties the main loop to Hollis. Elevations are rail-head metres; the loop climbs ~2.7% on the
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
    // Coldwater line (east): leaves the main at M3, run-around loop and elevator spur at Coldwater
    { id: 'C1', x: 560, z: 300, y: 0, heading: E },
    { id: 'C2', x: 740, z: 300, y: -1, heading: E },
    { id: 'CA', x: 820, z: 300, y: -1, heading: E },
    { id: 'CR1', x: 870, z: 306, y: -1, heading: E },
    { id: 'CR2', x: 950, z: 306, y: -1, heading: E },
    { id: 'CB', x: 1000, z: 300, y: -1, heading: E },
    { id: 'CE', x: 1070, z: 300, y: -1, heading: E, label: 'Coldwater' },
    { id: 'EL1', x: 900, z: 282, y: -1, heading: E },
    { id: 'EL2', x: 990, z: 282, y: -1, heading: E, label: 'Grain elevator' },
    // High line (west): climbs from M8 to the Lookout wye, with an oil dock on one tail
    { id: 'H1', x: -560, z: -250, y: 15, heading: W },
    { id: 'H2', x: -720, z: -110, y: 18, heading: S },
    { id: 'WA', x: -720, z: 0, y: 18, heading: S, label: 'Lookout wye' },
    { id: 'WB', x: -820, z: 140, y: 18, heading: E },
    { id: 'WC', x: -620, z: 140, y: 18, heading: E },
    { id: 'WT1', x: -940, z: 140, y: 18, heading: E },
    { id: 'WT2', x: -500, z: 140, y: 18, heading: E, label: 'Oil dock' },
    // Black Ridge mine (south): leaves the main at M1, a long loaded track and an empties track
    { id: 'K1', x: -130, z: 335, y: -1, heading: E },
    { id: 'KA', x: 40, z: 370, y: -2, heading: E },
    { id: 'KL1', x: 400, z: 370, y: -2, heading: E, label: 'Black Ridge mine' },
    { id: 'KL2', x: 400, z: 388, y: -2, heading: E },
    // East line: leaves the Coldwater line at C1 and climbs north to the north line
    { id: 'EA1', x: 880, z: 60, y: 2, heading: N },
    { id: 'EA2', x: 880, z: -180, y: 6, heading: N },
    { id: 'EA3', x: 880, z: -460, y: 10, heading: N },
    // Cold storage spur off EA1
    { id: 'CS1', x: 912, z: 0, y: 2.5, heading: N },
    { id: 'CS2', x: 912, z: -130, y: 2.5, heading: N, label: 'Cold storage' },
    // Ironworks industrial district off EA2
    { id: 'I1', x: 1000, z: -300, y: 6, heading: E },
    { id: 'I2', x: 1060, z: -300, y: 6, heading: E },
    { id: 'SA1', x: 1070, z: -336, y: 6, heading: E },
    { id: 'SA2', x: 1260, z: -336, y: 6, heading: E, label: 'Lumber mill' },
    { id: 'SC', x: 1250, z: -300, y: 6, heading: E, label: 'Scrap yard' },
    { id: 'SB1', x: 1130, z: -264, y: 6, heading: E },
    { id: 'SB2', x: 1270, z: -264, y: 6, heading: E, label: 'Chemical plant' },
    // North line, running west. Hollis classification yard (double-ended, four tracks north of the main)
    { id: 'NE1', x: 700, z: -760, y: 14, heading: W },
    { id: 'KE2', x: 655, z: -772, y: 14, heading: W },
    { id: 'KE3', x: 610, z: -784, y: 14, heading: W },
    { id: 'KE4', x: 565, z: -796, y: 14, heading: W },
    { id: 'K4a', x: 520, z: -808, y: 14, heading: W },
    { id: 'K4b', x: 360, z: -808, y: 14, heading: W },
    { id: 'KW4', x: 315, z: -796, y: 14, heading: W },
    { id: 'KW3', x: 270, z: -784, y: 14, heading: W },
    { id: 'KW2', x: 225, z: -772, y: 14, heading: W },
    { id: 'KW1', x: 180, z: -760, y: 14, heading: W },
    { id: 'NJ', x: 60, z: -760, y: 15, heading: W, label: 'Hollis' },
    // Northgate passenger station: two platform tracks and a coach siding
    { id: 'NG1', x: -200, z: -760, y: 16, heading: W },
    { id: 'NGa', x: -250, z: -776, y: 16, heading: W },
    { id: 'NGb', x: -510, z: -776, y: 16, heading: W },
    { id: 'NGc', x: -660, z: -796, y: 16, heading: W, label: 'Coach siding' },
    { id: 'NG2', x: -560, z: -760, y: 16, heading: W },
    // West line: swings south to the Lookout wye, with the power plant spur
    { id: 'NW1', x: -900, z: -760, y: 18, heading: W },
    { id: 'NW2', x: -1120, z: -540, y: 18, heading: S },
    { id: 'PP1', x: -1090, z: -470, y: 18, heading: S },
    { id: 'PP2', x: -1090, z: -260, y: 18, heading: S, label: 'Power plant' },
    { id: 'NW3', x: -1120, z: -60, y: 18, heading: S },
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
    // Coldwater line (M3 becomes a junction; the main line stays the normal leg)
    { id: 'c1', a: 'M3', aSide: 'fwd', b: 'C1', bSide: 'back' },
    { id: 'c2', a: 'C1', aSide: 'fwd', b: 'C2', bSide: 'back' },
    { id: 'c3', a: 'C2', aSide: 'fwd', b: 'CA', bSide: 'back' },
    { id: 'c4', a: 'CA', aSide: 'fwd', b: 'CB', bSide: 'back' },
    { id: 'c5', a: 'CA', aSide: 'fwd', b: 'CR1', bSide: 'back', bend: 0.3 },
    { id: 'c6', a: 'CR1', aSide: 'fwd', b: 'CR2', bSide: 'back' },
    { id: 'c7', a: 'CR2', aSide: 'fwd', b: 'CB', bSide: 'back', bend: 0.3 },
    { id: 'c8', a: 'CB', aSide: 'fwd', b: 'CE', bSide: 'back' },
    { id: 'e1', a: 'C2', aSide: 'fwd', b: 'EL1', bSide: 'back', bend: 0.35 },
    { id: 'e2', a: 'EL1', aSide: 'fwd', b: 'EL2', bSide: 'back' },
    // High line and wye (M8 becomes a junction)
    { id: 'h1', a: 'M8', aSide: 'fwd', b: 'H1', bSide: 'back' },
    { id: 'h2', a: 'H1', aSide: 'fwd', b: 'H2', bSide: 'back', bend: 0.45 },
    { id: 'h3', a: 'H2', aSide: 'fwd', b: 'WA', bSide: 'back' },
    { id: 'w1', a: 'WA', aSide: 'fwd', b: 'WB', bSide: 'fwd', bend: 0.5 },
    { id: 'w2', a: 'WA', aSide: 'fwd', b: 'WC', bSide: 'back', bend: 0.5 },
    { id: 'w3', a: 'WB', aSide: 'fwd', b: 'WC', bSide: 'back' },
    { id: 'w4', a: 'WB', aSide: 'back', b: 'WT1', bSide: 'fwd' },
    { id: 'w5', a: 'WC', aSide: 'fwd', b: 'WT2', bSide: 'back' },
    // Mine branch (M1 becomes a junction; the main line stays the normal leg)
    { id: 'k1', a: 'M1', aSide: 'fwd', b: 'K1', bSide: 'back' },
    { id: 'k2', a: 'K1', aSide: 'fwd', b: 'KA', bSide: 'back' },
    { id: 'k3', a: 'KA', aSide: 'fwd', b: 'KL1', bSide: 'back' },
    { id: 'k4', a: 'KA', aSide: 'fwd', b: 'KL2', bSide: 'back', bend: 0.3 },
    // East line (C1 becomes a junction; the Coldwater line stays the normal leg)
    { id: 'x1', a: 'C1', aSide: 'fwd', b: 'EA1', bSide: 'back', bend: 0.32 },
    { id: 'x2', a: 'EA1', aSide: 'fwd', b: 'EA2', bSide: 'back' },
    { id: 'f1', a: 'EA1', aSide: 'fwd', b: 'CS1', bSide: 'back', bend: 0.35 },
    { id: 'f2', a: 'CS1', aSide: 'fwd', b: 'CS2', bSide: 'back' },
    { id: 'x3', a: 'EA2', aSide: 'fwd', b: 'EA3', bSide: 'back' },
    { id: 'i1', a: 'EA2', aSide: 'fwd', b: 'I1', bSide: 'back', bend: 0.5 },
    { id: 'i2', a: 'I1', aSide: 'fwd', b: 'I2', bSide: 'back' },
    { id: 'sa1', a: 'I1', aSide: 'fwd', b: 'SA1', bSide: 'back', bend: 0.35 },
    { id: 'sa2', a: 'SA1', aSide: 'fwd', b: 'SA2', bSide: 'back' },
    { id: 'i3', a: 'I2', aSide: 'fwd', b: 'SC', bSide: 'back' },
    { id: 'sb1', a: 'I2', aSide: 'fwd', b: 'SB1', bSide: 'back', bend: 0.35 },
    { id: 'sb2', a: 'SB1', aSide: 'fwd', b: 'SB2', bSide: 'back' },
    { id: 'x4', a: 'EA3', aSide: 'fwd', b: 'NE1', bSide: 'back', bend: 0.5 },
    // Hollis yard: main through track first, then the four classification tracks, then the ladders
    { id: 'n1', a: 'NE1', aSide: 'fwd', b: 'KW1', bSide: 'back' },
    { id: 'hy1', a: 'NE1', aSide: 'fwd', b: 'KE2', bSide: 'back', bend: 0.3 },
    { id: 'ht1', a: 'KE2', aSide: 'fwd', b: 'KW2', bSide: 'back' },
    { id: 'hy2', a: 'KE2', aSide: 'fwd', b: 'KE3', bSide: 'back', bend: 0.3 },
    { id: 'ht2', a: 'KE3', aSide: 'fwd', b: 'KW3', bSide: 'back' },
    { id: 'hy3', a: 'KE3', aSide: 'fwd', b: 'KE4', bSide: 'back', bend: 0.3 },
    { id: 'ht3', a: 'KE4', aSide: 'fwd', b: 'KW4', bSide: 'back' },
    { id: 'hy4', a: 'KE4', aSide: 'fwd', b: 'K4a', bSide: 'back', bend: 0.3 },
    { id: 'ht4', a: 'K4a', aSide: 'fwd', b: 'K4b', bSide: 'back' },
    { id: 'hw4', a: 'K4b', aSide: 'fwd', b: 'KW4', bSide: 'back', bend: 0.3 },
    { id: 'hw3', a: 'KW4', aSide: 'fwd', b: 'KW3', bSide: 'back', bend: 0.3 },
    { id: 'hw2', a: 'KW3', aSide: 'fwd', b: 'KW2', bSide: 'back', bend: 0.3 },
    { id: 'hw1', a: 'KW2', aSide: 'fwd', b: 'KW1', bSide: 'back', bend: 0.3 },
    { id: 'n2', a: 'KW1', aSide: 'fwd', b: 'NJ', bSide: 'back' },
    // Summit cutoff: M5 becomes a junction; joins the north line at Hollis junction
    { id: 'u1', a: 'M5', aSide: 'fwd', b: 'NJ', bSide: 'back', bend: 0.4 },
    { id: 'n3', a: 'NJ', aSide: 'fwd', b: 'NG1', bSide: 'back' },
    // Northgate
    { id: 'g1', a: 'NG1', aSide: 'fwd', b: 'NG2', bSide: 'back' },
    { id: 'g2', a: 'NG1', aSide: 'fwd', b: 'NGa', bSide: 'back', bend: 0.3 },
    { id: 'g3', a: 'NGa', aSide: 'fwd', b: 'NGb', bSide: 'back' },
    { id: 'g4', a: 'NGb', aSide: 'fwd', b: 'NG2', bSide: 'back', bend: 0.3 },
    { id: 'g5', a: 'NGb', aSide: 'fwd', b: 'NGc', bSide: 'back', bend: 0.3 },
    // West line back to the wye (WT1 stops being a dead end)
    { id: 'n4', a: 'NG2', aSide: 'fwd', b: 'NW1', bSide: 'back' },
    { id: 'n5', a: 'NW1', aSide: 'fwd', b: 'NW2', bSide: 'back', bend: 0.5 },
    { id: 'n6', a: 'NW2', aSide: 'fwd', b: 'NW3', bSide: 'back' },
    { id: 'p1', a: 'NW2', aSide: 'fwd', b: 'PP1', bSide: 'back', bend: 0.35 },
    { id: 'p2', a: 'PP1', aSide: 'fwd', b: 'PP2', bSide: 'back' },
    { id: 'n7', a: 'NW3', aSide: 'fwd', b: 'WT1', bSide: 'back', bend: 0.5 },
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
  M3: { name: 'Coldwater junction', legs: ['Main line', 'Coldwater line'] },
  C2: { name: 'Elevator switch', legs: ['Coldwater', 'Grain elevator'] },
  CA: { name: 'Coldwater west', legs: ['Main track', 'Run-around'] },
  CB: { name: 'Coldwater east', legs: ['Main track', 'Run-around'] },
  M8: { name: 'High line junction', legs: ['Main line', 'High line'] },
  WA: { name: 'Wye top', legs: ['West leg', 'East leg'] },
  WB: { name: 'Wye west', legs: ['Wye top', 'Wye base'] },
  WC: { name: 'Wye east', legs: ['Wye top', 'Wye base'] },
  M1: { name: 'Mine junction', legs: ['Main line', 'Mine branch'] },
  KA: { name: 'Mine ladder', legs: ['Loaded track', 'Empties track'] },
  C1: { name: 'East junction', legs: ['Coldwater', 'East line'] },
  EA1: { name: 'Cold storage switch', legs: ['East line', 'Cold storage'] },
  EA2: { name: 'Ironworks junction', legs: ['East line', 'Ironworks'] },
  I1: { name: 'Lumber mill switch', legs: ['Ironworks lead', 'Lumber mill'] },
  I2: { name: 'Chemical plant switch', legs: ['Scrap yard', 'Chemical plant'] },
  NE1: { name: 'Hollis east', legs: ['Main line', 'Yard tracks'] },
  KE2: { name: 'Hollis east ladder 1', legs: ['Hollis 1', 'Hollis 2-4'] },
  KE3: { name: 'Hollis east ladder 2', legs: ['Hollis 2', 'Hollis 3-4'] },
  KE4: { name: 'Hollis east ladder 3', legs: ['Hollis 3', 'Hollis 4'] },
  KW4: { name: 'Hollis west ladder 3', legs: ['Hollis 3', 'Hollis 4'] },
  KW3: { name: 'Hollis west ladder 2', legs: ['Hollis 2', 'Hollis 3-4'] },
  KW2: { name: 'Hollis west ladder 1', legs: ['Hollis 1', 'Hollis 2-4'] },
  KW1: { name: 'Hollis west', legs: ['Main line', 'Yard tracks'] },
  M5: { name: 'Summit cutoff', legs: ['Main loop', 'Cutoff to Hollis'] },
  NJ: { name: 'Hollis junction', legs: ['Hollis yard', 'Summit cutoff'] },
  NG1: { name: 'Northgate east', legs: ['Platform 1', 'Platform 2'] },
  NGb: { name: 'Coach siding switch', legs: ['Platform 2', 'Coach siding'] },
  NG2: { name: 'Northgate west', legs: ['Platform 1', 'Platform 2'] },
  NW2: { name: 'Power plant switch', legs: ['West line', 'Power plant'] },
};

/** Places where cars can be spotted for jobs: an edge and a range along it (metres from its start). */
export interface Industry {
  id: string;
  name: string;
  /** Short hint on how to get there. */
  where: string;
  edge: string;
  from: number;
  to: number;
}

export const INDUSTRIES: Industry[] = [
  { id: 'quarry', name: 'the Quarry', where: 'up the quarry branch from Quarry junction', edge: 'q3', from: 0, to: 1e9 },
  { id: 'elevator', name: 'the Grain elevator', where: 'on the Coldwater line, take the elevator switch', edge: 'e2', from: 0, to: 1e9 },
  { id: 'oil', name: 'the Oil dock', where: 'on the high line, past the Lookout wye', edge: 'w5', from: 0, to: 1e9 },
  { id: 'coldwater', name: 'Coldwater team track', where: 'at the far end of the Coldwater line', edge: 'c8', from: 0, to: 1e9 },
  { id: 'mine', name: 'Black Ridge mine', where: 'on the mine branch off the west end of Ember Tank, empties track', edge: 'k4', from: 0, to: 1e9 },
  { id: 'yard', name: 'Yard track 1', where: 'in the yard off the west side', edge: 'y2', from: 0, to: 1e9 },
  { id: 'lumber', name: 'the Lumber mill', where: 'in Ironworks: East line, Ironworks junction, then the north spur', edge: 'sa2', from: 0, to: 1e9 },
  { id: 'scrap', name: 'the Scrap yard', where: 'in Ironworks: straight through both Ironworks switches', edge: 'i3', from: 0, to: 1e9 },
  { id: 'chemical', name: 'the Chemical plant', where: 'in Ironworks: take the south spur at the second switch', edge: 'sb2', from: 0, to: 1e9 },
  { id: 'power', name: 'the Power plant', where: 'on the west line, south of the big curve', edge: 'p2', from: 0, to: 1e9 },
  { id: 'cold', name: 'Cold storage', where: 'just up the East line from East junction', edge: 'f2', from: 0, to: 1e9 },
  { id: 'platform', name: 'Northgate platform 2', where: 'at Northgate station on the north line', edge: 'g3', from: 0, to: 1e9 },
  { id: 'hollis2', name: 'Hollis track 2', where: 'in Hollis yard on the north line', edge: 'ht2', from: 0, to: 1e9 },
  { id: 'hollis3', name: 'Hollis track 3', where: 'in Hollis yard on the north line', edge: 'ht3', from: 0, to: 1e9 },
];

/** Road crossings: an edge and the distance along it. */
export const CROSSINGS = [
  { id: 'X1', edge: 'c1', s: 140, road: 'Coldwater Road' },
  { id: 'X2', edge: 'm1', s: 50, road: 'Ember Tank Road' },
  { id: 'X3', edge: 'm6', s: 150, road: 'Ridge Road' },
  { id: 'X4', edge: 'x3', s: 120, road: 'Mill Road' },
  { id: 'X5', edge: 'n4', s: 160, road: 'Station Road' },
] as const;
