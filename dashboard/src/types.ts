export interface Sample {
  t: number;
  phase: string;
  n: number;
  e: number;
  alt: number;
  roll: number;
  pitch: number;
  yaw: number;
  state: string;
  fault: string;
  command: number;
  target: number;
  jaw: number;
  refused: number;
}
export interface Flight {
  source: string;
  pickup: [number, number];
  drop: [number, number];
  events: { t: number; text: string }[];
  samples: Sample[];
}
export interface BenchRow {
  t: number;
  target: number;
  command: number;
  jaw: number;
  state: string;
  fault: string;
  refused: boolean;
}
