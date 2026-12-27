import Box from "@mui/material/Box";
import { divIcon, latLngBounds } from "leaflet";
import { useState } from "react";
import { Marker, Polygon, Popup, useMap, useMapEvents } from "react-leaflet";
import { Link } from "react-router";

import type { DistrictOutline, DistrictTrain } from "../api";
import { groupTrains, MARKER } from "../districtMap";
import { delayLabel, positionLabel } from "../format";
import { INK, YELLOW } from "../theme";
import { BaseMap } from "./BaseMap";

const CREDIT =
  'districts <a href="https://www.geoboundaries.org">geoBoundaries</a> (<a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>)';

function TrainMarkers({ trains }: { trains: DistrictTrain[] }) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return groupTrains(trains, (point) => map.project(point, zoom)).map(({ trains: here, point }) => {
    const names = here.map(({ number, name }) => `${number} ${name}`).join(", ");
    return (
      <Marker
        key={here.map(({ number, start_date }) => `${number} ${start_date}`).join()}
        position={point}
        title={here.length > 1 ? `${here.length} trains: ${names}` : names}
        icon={divIcon({
          className: "train-marker",
          html: `<span>${here.length > 1 ? here.length : ""}</span>`,
          iconSize: [MARKER, MARKER],
        })}
      >
        <Popup maxWidth={160} minWidth={160} maxHeight={170} autoPanPaddingTopLeft={[46, 8]}>
          {here.map((train) => (
            <Box key={`${train.number} ${train.start_date}`} sx={{ "& + &": { mt: 1 } }}>
              <Link to={`/train/${train.number}?date=${train.start_date}`}>
                {train.number} {train.name}
              </Link>
              <br />
              {train.position && positionLabel(train.position)}, {delayLabel(train.delay ?? 0).toLowerCase()}
            </Box>
          ))}
        </Popup>
      </Marker>
    );
  });
}

export default function DistrictMap({ district, trains }: { district: DistrictOutline; trains: DistrictTrain[] }) {
  return (
    <Box
      sx={{
        "& .train-marker": { display: "grid", placeItems: "center", borderRadius: "50%" },
        "& .train-marker:focus-visible": { outline: `3px solid ${INK}`, outlineOffset: 2 },
        "& .train-marker span": {
          display: "grid",
          placeItems: "center",
          boxSizing: "border-box",
          width: MARKER,
          height: MARKER,
          borderRadius: "50%",
          border: `2px solid ${INK}`,
          bgcolor: YELLOW,
          color: INK,
          fontSize: "0.875rem",
          fontWeight: 600,
        },
        "& .train-marker span:empty": { width: 18, height: 18, borderWidth: 4 },
      }}
    >
      <BaseMap bounds={latLngBounds(district.outline.flat())} credit={CREDIT}>
        <Polygon positions={district.outline} interactive={false} pathOptions={{ color: "#1f5fbf", weight: 3, fillOpacity: 0.06 }} />
        <TrainMarkers trains={trains} />
      </BaseMap>
    </Box>
  );
}
