import { latLngBounds } from "leaflet";
import { CircleMarker, Polyline, Tooltip } from "react-leaflet";

import type { TrainStatus } from "../api";
import { clock, headline } from "../format";
import { INK, YELLOW } from "../theme";
import { BaseMap } from "./BaseMap";

export default function RouteMap({ status }: { status: TrainStatus }) {
  const { track, position, stops } = status;
  const points = track.map(([lat, lng]): [number, number] => [lat, lng]);
  const covered = position ? points.slice(0, track.filter(([, , km]) => km <= position.km).length) : [];
  if (position?.point) covered.push(position.point);
  const pointAtKm = new Map(track.map(([lat, lng, km]): [number, [number, number]] => [Math.round(km), [lat, lng]]));

  return (
    <BaseMap bounds={latLngBounds(points)}>
      <Polyline positions={points} pathOptions={{ color: "#6b7280", weight: 4, opacity: 0.8 }} />
      <Polyline positions={covered} pathOptions={{ color: "#1f5fbf", weight: 5 }} />
      {stops.map((stop) => {
        const point = pointAtKm.get(stop.km);
        return (
          point && (
            <CircleMarker
              key={`${stop.code} ${stop.km}`}
              center={point}
              radius={5}
              pathOptions={{ color: INK, weight: 2, fillColor: "#fff", fillOpacity: 1 }}
            >
              <Tooltip>
                {stop.name} {clock(stop.actual_arrival ?? stop.arrival ?? stop.departure)}
              </Tooltip>
            </CircleMarker>
          )
        );
      })}
      {position?.point && (
        <CircleMarker
          key={position.point.join()}
          center={position.point}
          radius={10}
          pathOptions={{ color: INK, weight: 4, fillColor: YELLOW, fillOpacity: 1 }}
        >
          <Tooltip>{headline(status)}</Tooltip>
        </CircleMarker>
      )}
    </BaseMap>
  );
}
