import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { flushSync } from "react-dom";

import { getRecentDelays, type PastRun, type TrainStatus } from "../api";
import { dateLabel, delayLabel } from "../format";

const STALE_MS = 10 * 60_000;

function result({ state, delays }: PastRun, code: string) {
  const delay = delays[code];
  if (delay !== undefined) return { text: delayLabel(delay), color: delay > 0 ? "error.main" : "success.main" };
  const text = state === "cancelled" ? "Cancelled" : state === "running" ? "No report yet" : "No report";
  return { text, color: "text.secondary" };
}

interface Props {
  status: TrainStatus;
  /** The station to start with. Without one it is the last. */
  usual: string | null;
  /** The chosen station, or null until the panel is opened. */
  station: string | null;
  onChoose: (code: string) => void;
}

export function RecentDelays({ status, usual, station, onChoose }: Props) {
  const stationInput = useRef<HTMLInputElement>(null);
  const open = station !== null;
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["delays", status.number],
    queryFn: ({ signal }) => getRecentDelays(status.number, signal),
    enabled: open,
    staleTime: STALE_MS,
  });
  const { stops } = status;
  if (!stops.length) return null;
  const stop = stops.find(({ code }) => code === (station ?? usual)) ?? stops[stops.length - 1];

  function show() {
    flushSync(() => onChoose(stop.code));
    stationInput.current?.focus();
  }

  return (
    <Paper component="section" variant="outlined" aria-label="Recent delays" sx={{ p: 2, mb: 2.5 }}>
      <Typography variant="h2" gutterBottom>
        Recent delays
      </Typography>
      {!open && (
        <>
          <Typography color="textSecondary" sx={{ mb: 1.5 }}>
            See how late this train was at your stop on its runs from the last 4 days.
          </Typography>
          <Button variant="outlined" onClick={show}>
            Show recent delays
          </Button>
        </>
      )}
      {open && (
        <TextField
          select
          fullWidth
          label="Station"
          inputRef={stationInput}
          value={stop.code}
          onChange={(event) => onChoose(event.target.value)}
          sx={{ mt: 1, maxWidth: 420 }}
        >
          {stops.map(({ code, name }) => (
            <MenuItem key={code} value={code}>
              {name}
            </MenuItem>
          ))}
        </TextField>
      )}
      {open && isFetching && !data && (
        <Typography role="status" color="textSecondary" sx={{ mt: 1.5 }}>
          Checking the last runs…
        </Typography>
      )}
      {open && error && !data && !isFetching && (
        <Alert
          severity="error"
          variant="outlined"
          sx={{ mt: 1.5 }}
          action={
            <Button color="inherit" onClick={() => refetch()}>
              Try again
            </Button>
          }
        >
          {error.message}
        </Alert>
      )}
      {open && data && data.runs.length > 0 && (
        <Box component="ul" sx={{ listStyle: "none", m: 0, mt: 1.5, p: 0, maxWidth: 420 }}>
          {data.runs.map((run) => {
            const { text, color } = result(run, stop.code);
            return (
              <Box
                component="li"
                key={run.start_date}
                sx={{ display: "flex", justifyContent: "space-between", gap: 2, py: 0.75, borderTop: 1, borderColor: "divider" }}
              >
                <span>Started {dateLabel(run.start_date)}</span>
                <Box component="span" sx={{ color, fontWeight: 600 }}>
                  {text}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
      {open && data && !data.runs.length && !data.unchecked && (
        <Typography sx={{ mt: 1.5 }}>This train did not run in the last 4 days.</Typography>
      )}
      {open && data && data.unchecked > 0 && (
        <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
          {data.unchecked === 1 ? "1 run" : `${data.unchecked} runs`} could not be checked.
        </Typography>
      )}
    </Paper>
  );
}
