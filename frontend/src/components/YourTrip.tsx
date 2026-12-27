import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";

import type { Stop } from "../api";
import { dateLabel, istNow, stopNote } from "../format";
import { useNow } from "../hooks";
import type { Trip } from "../trip";
import { JourneyEnd } from "./JourneyEnd";

interface EndProps {
  label: string;
  stop: Stop;
  planned: string | null;
  expected: string | null;
  /** What to say once the train has left where you get on, or arrived where you get off. */
  reached: string | null;
  today: string;
}

function End({ label, stop, planned, expected, reached, today }: EndProps) {
  const time = expected ?? planned;
  // The delay on the stop is for its arrival. A train that arrives early can still leave late.
  const delay = planned && expected ? Math.round((Date.parse(expected) - Date.parse(planned)) / 60_000) : null;
  let note = stopNote({ ...stop, delay });
  let color = stop.status === "skipped" || (delay ?? 0) > 0 ? "error.main" : "success.main";
  if (stop.status === "unreported") color = "text.secondary";
  if (reached) note = note ? `${reached}, ${note.toLowerCase()}` : reached;
  return (
    <Box>
      <Typography variant="body2" color="textSecondary">
        {label}
      </Typography>
      {planned && time && (
        <JourneyEnd
          planned={planned}
          expected={expected}
          station={stop}
          day={time.slice(0, 10) === today ? undefined : dateLabel(time)}
        />
      )}
      {note && (
        <Typography variant="body2" sx={{ fontWeight: 600, color }}>
          {note}
        </Typography>
      )}
      {!!stop.platform && (
        <Typography variant="body2" color="textSecondary">
          Platform {stop.platform}
        </Typography>
      )}
    </Box>
  );
}

/** The times at the two stations the user searched for. */
export function YourTrip({ trip: { on, off } }: { trip: Trip }) {
  const today = istNow(useNow(60_000)).slice(0, 10);
  const left = on.status === "departed" ? "Left" : on.status === "at" ? "At the station" : null;
  const arrived = off.status === "departed" || off.status === "at" ? "Arrived" : null;
  return (
    <Paper component="section" variant="outlined" aria-label="Your trip" sx={{ p: 2, mt: 2 }}>
      <Typography variant="h2" gutterBottom>
        Your trip
      </Typography>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
        <End
          label="Get on"
          stop={on}
          planned={on.departure}
          expected={on.actual_departure}
          reached={left}
          today={today}
        />
        <End
          label="Get off"
          stop={off}
          planned={off.arrival}
          expected={off.actual_arrival}
          reached={arrived}
          today={today}
        />
      </Box>
    </Paper>
  );
}
