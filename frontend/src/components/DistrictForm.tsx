import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import { type SubmitEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router";

import type { District } from "../api";

interface Props {
  districts: District[];
  district?: District;
}

export function DistrictForm({ districts, district: initial }: Props) {
  const navigate = useNavigate();
  const [state, setState] = useState(initial?.state ?? null);
  const [district, setDistrict] = useState(initial ?? null);
  const [submitted, setSubmitted] = useState(false);
  const states = useMemo(() => [...new Set(districts.map((one) => one.state))].sort(), [districts]);
  const inState = useMemo(
    () => districts.filter((one) => one.state === state).sort((a, b) => a.name.localeCompare(b.name)),
    [districts, state],
  );

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (district) navigate(`/district/${district.id}`);
  }

  return (
    <Paper
      component="form"
      variant="outlined"
      noValidate
      aria-label="Trains in a district"
      onSubmit={submit}
      sx={{ p: 2, display: "grid", gap: 1.5, alignItems: "start", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr auto" } }}
    >
      <Autocomplete
        value={state}
        options={states}
        autoHighlight
        noOptionsText="No states match."
        onChange={(_, chosen) => {
          setState(chosen);
          setDistrict(null);
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label="State"
            error={submitted && !state}
            helperText={submitted && !state && "Choose a state from the list."}
          />
        )}
      />
      <Autocomplete
        value={district}
        options={inState}
        autoHighlight
        disabled={!state}
        noOptionsText="No districts match. Those without a railway station are left out."
        getOptionLabel={(one) => one.name}
        getOptionKey={(one) => one.id}
        isOptionEqualToValue={(option, chosen) => option.id === chosen.id}
        onChange={(_, chosen) => setDistrict(chosen)}
        renderInput={(params) => (
          <TextField
            {...params}
            label="District"
            error={submitted && !!state && !district}
            helperText={submitted && !!state && !district && "Choose a district from the list."}
          />
        )}
      />
      <Button type="submit" variant="contained" sx={{ height: 56, px: 3 }}>
        Show trains
      </Button>
    </Paper>
  );
}
