import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

import type { Station } from "../api";
import { clock } from "../format";

interface JourneyEndProps {
  planned: string | null;
  expected?: string | null;
  station: Station;
  day?: string;
}

/** The time and station where a journey starts or ends. */
export function JourneyEnd({ planned, expected, station, day }: JourneyEndProps) {
  return (
    <Box>
      <Typography sx={{ fontWeight: 600, fontSize: "1.25rem", lineHeight: 1.2 }}>
        {clock(expected ?? planned)}
        {expected && planned && clock(expected) !== clock(planned) && (
          <Typography component="s" variant="body2" color="textSecondary" sx={{ ml: 0.75 }}>
            {clock(planned)}
          </Typography>
        )}
        {day && " "}
        {day && (
          <Typography component="span" variant="body2" color="textSecondary" sx={{ whiteSpace: "nowrap" }}>
            {day}
          </Typography>
        )}
      </Typography>
      <Typography variant="body2" color="textSecondary">
        {station.name.endsWith(station.code) ? station.name : `${station.name} ${station.code}`}
      </Typography>
    </Box>
  );
}
