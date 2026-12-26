/** The house file: everything the 3D tour knows about one house. Units are feet. */
export type XY = [number, number];
export type XYZ = [number, number, number];

export interface Opening {
  type: 'window' | 'door' | 'cased' | 'slider' | 'garage' | 'pocket' | 'barn' | 'niche' | 'screendoor';
  /** Plan coordinates along the wall's axis; for a diagonal wall, distances from `a`. */
  span: XY;
  /** Heights above the level's floor. `sill` defaults to 0. */
  sill?: number;
  head: number;
  units?: number;
  leaves?: 1 | 2;
  glass?: boolean;
  frosted?: boolean;
  name?: string;
  /** Sash colour seen from outside; white when omitted. */
  frame?: string;
  /** Divided lights across the top, as on the front windows. */
  grid?: boolean;
  /** Which end the hinge is on (the lower or higher coordinate) and which way the leaf opens along the other axis. */
  swing?: ['lo' | 'hi', '+' | '-'];
  /** Stands closed until someone walks up to it. */
  shut?: boolean;
  mat?: string;
}

export interface Wall {
  id: string;
  a: XY;
  b: XY;
  /** Thickness; 0.33 when omitted. */
  t?: number;
  kind?: 'wall' | 'rail' | 'screen';
  /** Finish on any face that looks outdoors. */
  out?: string;
  /** This end stops in the open on purpose (tour:check expects every other end to meet a wall). */
  freeEnd?: 'a' | 'b';
  height?: number;
  posts?: number[];
  /** Rails only: how far each end rises above the level floor. */
  slope?: XY;
  /** Rails: `stair` (wood posts and handrail), `bars` (level black bars) or `deck`. */
  style?: 'stair' | 'bars' | 'deck';
  openings?: Opening[];
}

export interface Room {
  id: string;
  name: string;
  poly: XY[];
  /** Finished rectangle used for the size label: x0, y0, x1, y1. Defaults to the polygon's bounds less the walls. */
  rect?: [number, number, number, number];
  floor?: string;
  wall?: string;
  /** Floor height relative to the level. */
  z?: number;
  /** Ceiling height above the level's floor. null means open sky. */
  ceiling?: number | null;
  /** Small spaces: walkable, but not labelled or listed. */
  minor?: boolean;
  /** Moulding where wall meets ceiling. */
  crown?: boolean;
  /** Panelling up the wall, to this height. */
  wainscot?: number;
  /** false leaves out baseboards and door casings (garage, storage). */
  trim?: boolean;
  trimMat?: string;
  ceilingMat?: string;
  heated?: boolean;
  outdoor?: boolean;
  /** Inside a chimney or chase: nothing to walk on. */
  solid?: boolean;
  /** No floor here (a stairwell seen from above). */
  void?: boolean;
  /** No ceiling here (a stair seen from below). */
  open?: boolean;
}

/** A ceiling that falls away from a line: height = from - pitch * distance past `at`. */
export interface Slope {
  axis: 'x' | 'y';
  at: number;
  dir: 1 | -1;
  pitch: number;
  from: number;
  region: [number, number, number, number];
}

export interface Level {
  id: string;
  name: string;
  z: number;
  height: number;
  /** Printed heated area, checked by tour:check. */
  area: number;
  walls: Wall[];
  rooms: Room[];
  slopes?: Slope[];
}

export interface Stair {
  id: string;
  from: string;
  to: string;
  /** Centre of the first riser and of the top nosing. */
  a: XY;
  b: XY;
  width: number;
  risers: number;
  z0?: number;
  z1?: number;
  landing?: [number, number, number, number];
  mat?: string;
}

/** A flat roof surface: z = at.z + dx*(x-at.x) + dy*(y-at.y) over a plan polygon. */
export interface Roof {
  id: string;
  mat: string;
  plane: { at: XYZ; dx: number; dy: number };
  /** Depth from the surface to the soffit; 0.55 when omitted. */
  t?: number;
  poly: XY[];
}

/** Outside wall above the first floor's ceiling: gables, bands, dormer cheeks. */
export interface Panel {
  id: string;
  mat: string;
  a: XY;
  b: XY;
  bottom: number;
  /** [distance from a, height] */
  top: XY[];
  bottomProfile?: XY[];
  openings?: Opening[];
}

export interface Solid {
  mat: string;
  /** x0, y0, z0, x1, y1, z1 */
  box: [number, number, number, number, number, number];
  level?: string;
  ceiling?: boolean;
}

/** An upright shape: a profile in x and z, pushed from y0 to y1. */
export interface Cutout { mat: string; profile: XY[]; y: XY }

/** A fixture or a piece of furniture. `kind` is a name in props.ts; give `box` (footprint) or `at` with `size`. */
export interface Item {
  kind: string;
  level?: string;
  box?: [number, number, number, number];
  at?: XY;
  size?: XY;
  /** The way the front looks: N is the rear of the lot, S the street; or degrees. */
  face?: 'N' | 'S' | 'E' | 'W' | number;
  /** Height above the level's floor. */
  z?: number;
  h?: number;
  /** Furniture is virtual and can be switched off; everything else belongs to the house. */
  virtual?: boolean;
  /** Hangs from the ceiling, so it goes when a floor is seen from above. */
  ceiling?: boolean;
  mat?: string; top?: string; pull?: string; seat?: string; legs?: string; cover?: string; accent?: string; border?: string;
  colors?: string[]; pillows?: string[];
  over?: number; lap?: number; crown?: number; n?: number; rows?: number; r?: number; s?: number; drop?: number; hang?: number; track?: number;
  at3?: number[]; fire?: [number, number, number];
  drawers?: boolean; glassTop?: boolean; back?: boolean; sink?: boolean; dishwasher?: boolean; round?: boolean; bare?: boolean; slide?: boolean; metal?: boolean; pedestal?: boolean; arms?: boolean;
}

export interface Site {
  lawn: number;
  /** Smooth rises and dips in the ground: centre, reach, height. */
  bumps?: { at: XY; r: XY; dz: number }[];
  paths: { mat: string; poly: XY[] }[];
  beds?: { mat: string; poly: XY[] }[];
  /** Woods: a ring sector of trees. Single trees: `at`. */
  trees?: { at: XY; h: number; pine?: boolean }[];
  woods?: { poly: XY[]; count: number; h: XY; pine: number }[];
  shrubs?: { at: XY; r: number; h: number }[];
}

/** One listing photo and where its camera stood. */
export interface Spot { photo: string; level: string; at: XY; eye: number; yaw: number; pitch: number; fov: number; title: string }

export interface House {
  finishes?: Record<string, string>;
  items: Item[];
  cutouts?: Cutout[];
  schema: 1;
  slug: string;
  name: string;
  grade: number;
  levels: Level[];
  stairs: Stair[];
  roofs: Roof[];
  panels: Panel[];
  solids: Solid[];
  site: Site;
  spots: Spot[];
  /** Id of the wall that holds the front door, for the "Step inside" sign. */
  entry?: string;
  views: Record<string, { eye: XYZ; look: XYZ }>;
  /** Printed dimensions: level, text on the plan, axis, from, to. */
  dims: [string, string, 'x' | 'y', string, string][];
}
