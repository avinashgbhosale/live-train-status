import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import { type SubmitEvent, useState } from "react";
import { useNavigate } from "react-router";

import { searchStations, type Station } from "../api";
import { addDays, istNow } from "../format";
import { useSuggestions } from "../hooks";

const MIN_LETTERS = 2;
const MAX_DAYS_AHEAD = 120;

const stationLabel = ({ name, code }: Station) => `${name} (${code})`;

interface StationFieldProps {
  label: string;
  value: Station | null;
  problem?: string;
  onChange: (station: Station | null) => void;
}

function StationField({ label, value, problem, onChange }: StationFieldProps) {
  const [text, setText] = useState(value ? stationLabel(value) : "");
  const typed = value && text === stationLabel(value) ? "" : text;
  const { options, loading, error, longEnough } = useSuggestions("stations", typed, MIN_LETTERS, searchStations);

  let emptyText = "No stations match.";
  if (!longEnough) emptyText = "Type a station name or code.";
  else if (error) emptyText = error.message;

  return (
    <Autocomplete<Station>
      value={value}
      inputValue={text}
      options={options}
      loading={loading}
      loadingText="Searching…"
      noOptionsText={emptyText}
      autoHighlight
      forcePopupIcon={false}
      filterOptions={(stations) => stations}
      getOptionLabel={stationLabel}
      getOptionKey={(station) => station.code}
      isOptionEqualToValue={(option, chosen) => option.code === chosen.code}
      onInputChange={(_, next) => setText(next)}
      onChange={(_, station) => onChange(station)}
      renderInput={(params) => <TextField {...params} label={label} error={!!problem} helperText={problem} />}
    />
  );
}

interface Props {
  from?: Station;
  to?: Station;
  date?: string;
}

export function JourneyForm({ from: initialFrom, to: initialTo, date: initialDate }: Props) {
  const navigate = useNavigate();
  const [today] = useState(() => istNow(Date.now()).slice(0, 10));
  const lastDay = addDays(today, MAX_DAYS_AHEAD);
  const [from, setFrom] = useState(initialFrom ?? null);
  const [to, setTo] = useState(initialTo ?? null);
  const [date, setDate] = useState(initialDate ?? today);
  const [submitted, setSubmitted] = useState(false);

  const problems: Record<"from" | "to" | "date", string | undefined> = {
    from: from ? undefined : "Choose a station from the list.",
    to: to ? undefined : "Choose a station from the list.",
    date: date >= today && date <= lastDay ? undefined : `Choose a date up to ${MAX_DAYS_AHEAD} days ahead.`,
  };
  if (from && from.code === to?.code) problems.to = "Choose a different station.";
  const shown: Partial<typeof problems> = submitted ? problems : {};

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!from || !to || problems.to || problems.date) return;
    navigate(`/between/${from.code}/${to.code}?date=${date}`);
  }

  function swap() {
    setFrom(to);
    setTo(from);
  }

  return (
    <Paper
      component="form"
      variant="outlined"
      noValidate
      aria-label="Trains between stations"
      onSubmit={submit}
      sx={{
        p: 2,
        display: "grid",
        gap: 1.5,
        alignItems: "start",
        gridTemplateColumns: { xs: "minmax(0, 1fr) auto", md: "minmax(0, 1fr) auto minmax(0, 1fr) 11rem auto" },
        "& > :not(button)": { gridColumn: { xs: "1 / 2", md: "auto" } },
      }}
    >
      <StationField label="From" value={from} problem={shown.from} onChange={setFrom} />
      <Tooltip title="Swap stations">
        <IconButton
          aria-label="Swap stations"
          onClick={swap}
          sx={{ mt: { xs: 5, md: 1 }, gridRow: { xs: "1 / 3", md: "auto" }, gridColumn: { xs: 2, md: "auto" } }}
        >
          <SwapHorizIcon sx={{ rotate: { xs: "90deg", md: "0deg" } }} />
        </IconButton>
      </Tooltip>
      <StationField label="To" value={to} problem={shown.to} onChange={setTo} />
      <TextField
        type="date"
        label="Date"
        value={date}
        error={!!shown.date}
        helperText={shown.date}
        onChange={(event) => setDate(event.target.value)}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: today, max: lastDay } }}
      />
      <Button type="submit" variant="contained" sx={{ height: 56, px: 3, gridColumn: { xs: "1 / -1", md: "auto" } }}>
        Find trains
      </Button>
    </Paper>
  );
}
