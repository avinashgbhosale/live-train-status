import type { DistrictTrain } from "./api";

export interface Spot {
  x: number;
  y: number;
}

export interface TrainGroup {
  trains: DistrictTrain[];
  point: [number, number];
}

/** The size of a marker in pixels. */
export const MARKER = 26;

/** Joins trains whose markers would cover each other. `toSpot` gives a point's place on the screen in pixels. */
export function groupTrains(trains: DistrictTrain[], toSpot: (point: [number, number]) => Spot): TrainGroup[] {
  const groups: (TrainGroup & { spot: Spot })[] = [];
  for (const train of trains) {
    const point = train.position?.point;
    if (!point) continue;
    const spot = toSpot(point);
    const near = groups.find((group) => Math.hypot(group.spot.x - spot.x, group.spot.y - spot.y) < MARKER);
    if (near) near.trains.push(train);
    else groups.push({ trains: [train], point, spot });
  }
  return groups.map(({ trains, point }) => ({ trains, point }));
}
