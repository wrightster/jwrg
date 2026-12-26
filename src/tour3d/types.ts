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

export interface House {
  schema: 1;
  slug: string;
  name: string;
  grade: number;
  levels: Level[];
  stairs: Stair[];
  roofs: Roof[];
  panels: Panel[];
  solids: Solid[];
  site: { lawn: number; paths: { mat: string; poly: XY[] }[] };
  spots: { photo: number; level: string; at: XY; eye?: number; look: XY; title?: string }[];
  views: Record<string, { eye: XYZ; look: XYZ }>;
  /** Printed dimensions: level, text on the plan, axis, from, to. */
  dims: [string, string, 'x' | 'y', string, string][];
}
