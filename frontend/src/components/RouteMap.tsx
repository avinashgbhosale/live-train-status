import "leaflet/dist/leaflet.css";

import Box from "@mui/material/Box";
import { latLngBounds } from "leaflet";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";

import type { TrainStatus } from "../api";
import { clock, headline } from "../format";
import { INK, YELLOW } from "../theme";

export default function RouteMap({ status }: { status: TrainStatus }) {
  const { track, position, stops } = status;
  const points = track.map(([lat, lng]): [number, number] => [lat, lng]);
  const covered = position ? points.slice(0, track.filter(([, , km]) => km <= position.km).length) : [];
  if (position?.point) covered.push(position.point);
  const pointAtKm = new Map(track.map(([lat, lng, km]): [number, [number, number]] => [Math.round(km), [lat, lng]]));

  return (
    <Box
      sx={(theme) => ({
        height: { xs: 300, md: "min(62vh, 560px)" },
        borderRadius: 1,
        overflow: "hidden",
        isolation: "isolate",
        "& .leaflet-container": { height: "100%", font: "inherit", bgcolor: "background.default" },
        ...theme.applyStyles("dark", {
          "& .leaflet-tile-pane": { filter: "invert(1) hue-rotate(180deg) brightness(.9) contrast(.9)" },
        }),
      })}
    >
      <MapContainer bounds={latLngBounds(points)} boundsOptions={{ padding: [24, 24] }} scrollWheelZoom={false}>
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={18}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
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
      </MapContainer>
    </Box>
  );
}
