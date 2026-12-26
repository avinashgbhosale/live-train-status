import ClearIcon from "@mui/icons-material/Clear";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { type SubmitEvent, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { searchTrains, type TrainMatch } from "../api";
import { useDebounced } from "../hooks";
import { INK, YELLOW } from "../theme";

const MIN_LETTERS = 3;

export function TrainSearch() {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const query = text.trim();
  const settled = useDebounced(query, 250);
  const longEnough = query.length >= MIN_LETTERS;

  const { data, error, isFetching } = useQuery({
    queryKey: ["search", settled],
    queryFn: ({ signal }) => searchTrains(settled, signal),
    enabled: settled.length >= MIN_LETTERS,
    staleTime: 60 * 60_000,
  });
  // Matches for earlier text must never be selectable, or Enter could open the wrong train.
  const current = longEnough && settled === query;

  function openTrain(number: string) {
    setText("");
    setOpen(false);
    input.current?.blur();
    navigate(`/train/${number}`);
  }

  function clear() {
    setText("");
    setOpen(false);
    input.current?.focus();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (/^\d{5}$/.test(query)) return openTrain(query);
    input.current?.focus();
    setOpen(true);
  }

  let emptyText = "No trains match. Try the 5-digit number.";
  if (!longEnough) emptyText = `Type at least ${MIN_LETTERS} letters or digits.`;
  else if (error) emptyText = error.message;

  return (
    <Box component="form" role="search" onSubmit={submit} sx={{ display: "flex" }}>
      <Autocomplete<TrainMatch>
        fullWidth
        value={null}
        inputValue={text}
        open={open}
        options={(current && data) || []}
        loading={longEnough && (!current || isFetching)}
        loadingText="Searching…"
        noOptionsText={emptyText}
        filterOptions={(options) => options}
        getOptionLabel={(train) => `${train.number} ${train.name}`}
        getOptionKey={(train) => train.number}
        isOptionEqualToValue={(option, value) => option.number === value.number}
        forcePopupIcon={false}
        clearOnBlur={false}
        onOpen={() => setOpen((input.current?.value.trim().length ?? 0) >= MIN_LETTERS)}
        onClose={() => setOpen(false)}
        onInputChange={(_, value, reason) => {
          if (reason !== "input" && reason !== "clear") return;
          setText(value);
          if (value.trim().length < MIN_LETTERS) setOpen(false);
        }}
        onChange={(_, train) => train && openTrain(train.number)}
        renderOption={({ key, ...props }, train) => (
          <Box component="li" key={key} {...props}>
            <Box component="b" sx={{ width: "4rem", flexShrink: 0, alignSelf: "flex-start" }}>
              {train.number}
            </Box>
            <Box>
              {train.name}
              <Typography variant="body2" color="textSecondary">
                {train.source.name} to {train.destination.name}
              </Typography>
            </Box>
          </Box>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            inputRef={input}
            size="small"
            placeholder="Train number or name"
            slotProps={{
              ...params.slotProps,
              // Autocomplete only offers its own clear button once an option is held as the value.
              input: {
                ...params.slotProps.input,
                endAdornment: text && (
                  <InputAdornment position="end">
                    <IconButton size="small" aria-label="Clear" onClick={clear} sx={{ color: INK }}>
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              },
              htmlInput: {
                ...params.slotProps.htmlInput,
                "aria-label": "Train number or name",
                maxLength: 60,
                enterKeyHint: "search",
              },
            }}
          />
        )}
        sx={{
          "& .MuiOutlinedInput-root": { bgcolor: "#fff", color: INK, borderRadius: "8px 0 0 8px" },
          "& .MuiOutlinedInput-notchedOutline": { borderColor: "transparent" },
          "& input::placeholder": { color: "#5d626d", opacity: 1 },
        }}
      />
      <Button
        type="submit"
        variant="contained"
        sx={{ bgcolor: YELLOW, color: INK, borderRadius: "0 8px 8px 0", px: 2.5, "&:hover": { bgcolor: "#e6b700" } }}
      >
        Track
      </Button>
    </Box>
  );
}
