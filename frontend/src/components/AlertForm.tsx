import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { type SubmitEvent, useState } from "react";

import type { TrainStatus } from "../api";
import { dayAndClock, duration } from "../format";
import { useNow } from "../hooks";
import { askToNotify, expectedAt, setNewAlert, unlockSound } from "../stopAlert";

const CHOICES = [10, 20, 30, 60];

export function AlertForm({ status, usual = "" }: { status: TrainStatus; usual?: string }) {
  const [chosen, setChosen] = useState(usual);
  const [minutes, setMinutes] = useState(20);
  const now = useNow(60_000);
  const active = status.state === "running" || status.state === "not_started";
  const stops = status.stops.filter((stop) => ["upcoming", "planned"].includes(stop.status) && expectedAt(stop));
  const stop = stops.find(({ code }) => code === chosen);
  if (!active || !stops.length) return null;

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!stop) return;
    unlockSound();
    askToNotify();
    const { number, name, start_date: date } = status;
    setNewAlert({ train: { number, name }, date, station: { code: stop.code, name: stop.name }, minutes });
  }

  return (
    <Paper
      component="form"
      variant="outlined"
      aria-label="Arrival alert"
      onSubmit={submit}
      sx={{
        p: 2,
        mb: 2.5,
        display: "grid",
        gap: 1.5,
        gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "minmax(0, 2fr) minmax(0, 1fr) auto" },
      }}
    >
      <Typography variant="h2" sx={{ gridColumn: "1 / -1" }}>
        Alert me before my stop
      </Typography>
      <TextField select label="Your stop" value={stop ? chosen : ""} onChange={(event) => setChosen(event.target.value)}>
        {stops.map((option) => (
          <MenuItem key={option.code} value={option.code}>
            {option.name}, {dayAndClock(expectedAt(option) ?? "", now)}
          </MenuItem>
        ))}
      </TextField>
      <TextField select label="How early" value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
        {CHOICES.map((choice) => (
          <MenuItem key={choice} value={choice}>
            {duration(choice)} before
          </MenuItem>
        ))}
      </TextField>
      <Button type="submit" variant="contained" disabled={!stop} sx={{ height: 56, px: 3 }}>
        Set alert
      </Button>
      <Typography variant="body2" color="textSecondary" sx={{ gridColumn: "1 / -1" }}>
        Works only while this site is open. A locked phone can stop it, so do not rely on it to wake you. You can have
        one alert at a time.
      </Typography>
    </Paper>
  );
}
