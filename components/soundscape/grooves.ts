/**
 * Drum and bass patterns, one character per 16th note of a 4/4 bar.
 * "x" = hit, "X" = accented hit, "o" (bass only) = fifth instead of root, "." = rest.
 */

export type GrooveId =
  | "dnb"
  | "halftime"
  | "oneDrop"
  | "techno"
  | "minimal"
  | "house"
  | "disco"
  | "afroHouse"
  | "amapiano"
  | "garage"
  | "breakbeat"
  | "dembow"
  | "boomBap"
  | "tripHop"
  | "downtempo"
  | "tribal"
  | "glitch"
  | "ambient";

export type Groove = {
  kick: string;
  snare: string;
  hat: string;
  /** Open hat or shaker layer */
  open: string;
  bass: string;
  /** 0–1 swing on 16ths */
  swing: number;
  /** Bass is a pitched log drum instead of a synth bass */
  logDrum?: boolean;
  /** Seeded random hits instead of fixed patterns */
  generative?: boolean;
  /** No drums at all (pads and textures only) */
  beatless?: boolean;
};

const EMPTY = "................";

export const GROOVES: Record<GrooveId, Groove> = {
  dnb: { kick: "X.........x.....", snare: "....X.......X...", hat: "x.x.x.x.x.x.x.x.", open: "......x.......x.", bass: "x.......x.o.....", swing: 0 },
  halftime: { kick: "X.....x.........", snare: "........X.......", hat: "x.x.x.x.x.x.x.x.", open: EMPTY, bass: "x.....x...o.....", swing: 0 },
  oneDrop: { kick: "........X.......", snare: "........x.......", hat: "x.x.x.x.x.x.x.x.", open: "..x...x...x...x.", bass: "x.....x.o...x...", swing: 0.12 },
  techno: { kick: "X...X...X...X...", snare: "............x...", hat: "..x...x...x...x.", open: "x.x.x.x.x.x.x.x.", bass: "..x...x...x...x.", swing: 0 },
  minimal: { kick: "X...X...X...X...", snare: EMPTY, hat: "..x...x...x...x.", open: "......x....x....", bass: "..x.....x.x.....", swing: 0.05 },
  house: { kick: "X...X...X...X...", snare: "....x.......x...", hat: "..x...x...x...x.", open: "x.x.x.x.x.x.x.x.", bass: "..x...x...x..o..", swing: 0.1 },
  disco: { kick: "X...X...X...X...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", open: "..x...x...x...x.", bass: "x.o.x.o.x.o.x.o.", swing: 0 },
  afroHouse: { kick: "X...X...X...X...", snare: EMPTY, hat: ".x.x.x.x.x.x.x.x", open: "x..x..x...x..x..", bass: "x.....x...x.....", swing: 0.08 },
  amapiano: { kick: "X.......X.......", snare: "....x.......x...", hat: "xxxxxxxxxxxxxxxx", open: "..x...x...x...x.", bass: "..x..x....x.x...", swing: 0.12, logDrum: true },
  garage: { kick: "X......x..x.....", snare: "....X.......X...", hat: "..x...x.x.x...x.", open: "......x.......x.", bass: "x.....x...x..o..", swing: 0.22 },
  breakbeat: { kick: "X.x.......xx....", snare: "....X..x.x..X..x", hat: "x.x.x.x.x.x.x.x.", open: "..............x.", bass: "x.x.......x.o...", swing: 0.05 },
  dembow: { kick: "X...x...X...x...", snare: "...x..x....x..x.", hat: "x.x.x.x.x.x.x.x.", open: EMPTY, bass: "x..x..x.x..x..x.", swing: 0 },
  boomBap: { kick: "X.......x.x.....", snare: "....X.......X...", hat: "x.x.x.x.x.x.x.x.", open: EMPTY, bass: "x.......x.x.....", swing: 0.28 },
  tripHop: { kick: "X......x..x.....", snare: "....X.......X...", hat: "x...x...x...x...", open: EMPTY, bass: "x......x........", swing: 0.16 },
  downtempo: { kick: "X.......X.......", snare: "....x.......x...", hat: "..x...x...x...x.", open: EMPTY, bass: "x.......x...o...", swing: 0.1 },
  tribal: { kick: "X.....x.....x...", snare: EMPTY, hat: "x.xx.xx.xx.xx.x.", open: "x..x..x..x..x.x.", bass: "x.....x.....x...", swing: 0.06 },
  glitch: { kick: EMPTY, snare: EMPTY, hat: EMPTY, open: EMPTY, bass: "x.......x.......", swing: 0, generative: true },
  ambient: { kick: EMPTY, snare: EMPTY, hat: EMPTY, open: EMPTY, bass: "x...............", swing: 0, beatless: true },
};

export const hit = (pattern: string, step: number) => {
  const c = pattern[step % 16];
  return c === "x" || c === "X" || c === "o";
};
export const accent = (pattern: string, step: number) => pattern[step % 16] === "X";
