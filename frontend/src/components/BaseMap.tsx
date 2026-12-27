import "leaflet/dist/leaflet.css";

import Box from "@mui/material/Box";
import { type LatLngBounds } from "leaflet";
import type { ReactNode } from "react";
import { MapContainer, TileLayer } from "react-leaflet";

interface Props {
  bounds: LatLngBounds;
  /** Credit for map data other than the background. */
  credit?: string;
  children: ReactNode;
}

export function BaseMap({ bounds, credit, children }: Props) {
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
      <MapContainer bounds={bounds} boundsOptions={{ padding: [24, 24] }} scrollWheelZoom={false}>
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={18}
          attribution={`&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors${credit ? `, ${credit}` : ""}`}
        />
        {children}
      </MapContainer>
    </Box>
  );
}
