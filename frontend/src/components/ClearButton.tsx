import ClearIcon from "@mui/icons-material/Clear";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";

/** Autocomplete only offers its own clear button once an option is chosen, not for typed text. */
export function ClearButton({ label = "Clear", onClick }: { label?: string; onClick: () => void }) {
  return (
    <InputAdornment position="end">
      <IconButton size="small" color="inherit" aria-label={label} onClick={onClick}>
        <ClearIcon fontSize="small" />
      </IconButton>
    </InputAdornment>
  );
}
