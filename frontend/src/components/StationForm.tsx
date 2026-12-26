import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import { type SubmitEvent, useState } from "react";
import { useNavigate } from "react-router";

import type { Station } from "../api";
import { choiceOf, StationField } from "./StationField";

export function StationForm({ station: initial }: { station?: Station }) {
  const navigate = useNavigate();
  const [choice, setChoice] = useState(() => choiceOf(initial));
  const [submitted, setSubmitted] = useState(false);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (choice.station) navigate(`/station/${choice.station.code}`);
  }

  return (
    <Paper
      component="form"
      variant="outlined"
      noValidate
      aria-label="Station board"
      onSubmit={submit}
      sx={{ p: 2, display: "grid", gap: 1.5, alignItems: "start", gridTemplateColumns: { xs: "1fr", sm: "1fr auto" } }}
    >
      <StationField
        label="Station"
        choice={choice}
        problem={submitted && !choice.station ? "Choose a station from the list." : undefined}
        onChange={setChoice}
      />
      <Button type="submit" variant="contained" sx={{ height: 56, px: 3 }}>
        Show trains
      </Button>
    </Paper>
  );
}
