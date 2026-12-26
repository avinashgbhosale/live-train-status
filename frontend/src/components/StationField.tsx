import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import { useRef } from "react";

import { searchStations, type Station } from "../api";
import { useSuggestions } from "../hooks";
import { ClearButton } from "./ClearButton";

const MIN_LETTERS = 2;

const stationLabel = ({ name, code }: Station) => `${name} (${code})`;

/** `station` is only set while `text` is its label, so edited text never stands for an earlier choice. */
export interface Choice {
  station: Station | null;
  text: string;
}

const NONE: Choice = { station: null, text: "" };
export const choiceOf = (station?: Station | null): Choice =>
  station ? { station, text: stationLabel(station) } : NONE;

interface StationFieldProps {
  label: string;
  choice: Choice;
  problem?: string;
  onChange: (choice: Choice) => void;
}

export function StationField({ label, choice, problem, onChange }: StationFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const { station, text } = choice;
  const { options, loading, error, longEnough } = useSuggestions(
    "stations",
    station ? "" : text,
    MIN_LETTERS,
    searchStations,
  );

  function clear() {
    onChange(NONE);
    input.current?.focus();
  }

  let emptyText = "No stations match.";
  if (!longEnough) emptyText = "Type a station name or code.";
  else if (error) emptyText = error.message;

  return (
    <Autocomplete<Station>
      value={station}
      inputValue={text}
      options={options}
      loading={loading}
      loadingText="Searching…"
      noOptionsText={emptyText}
      autoHighlight
      clearOnBlur={false}
      forcePopupIcon={false}
      filterOptions={(stations) => stations}
      getOptionLabel={stationLabel}
      getOptionKey={(station) => station.code}
      isOptionEqualToValue={(option, chosen) => option.code === chosen.code}
      onInputChange={(_, next, reason) => reason === "input" && onChange({ station: null, text: next })}
      onChange={(_, chosen) => chosen && onChange(choiceOf(chosen))}
      renderInput={(params) => (
        <TextField
          {...params}
          inputRef={input}
          label={label}
          error={!!problem}
          helperText={problem}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              endAdornment: text && <ClearButton label={`Clear ${label}`} onClick={clear} />,
            },
          }}
        />
      )}
    />
  );
}
