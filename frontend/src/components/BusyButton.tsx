import Button, { type ButtonProps } from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";

interface Props extends ButtonProps {
  busy: boolean;
  onClick: () => void;
}

/** Material UI's own loading state disables the button, which loses the keyboard user's place. */
export function BusyButton({ busy, startIcon, onClick, ...props }: Props) {
  return (
    <Button
      {...props}
      aria-disabled={busy}
      startIcon={busy ? <CircularProgress size={18} color="inherit" aria-hidden /> : startIcon}
      onClick={() => !busy && onClick()}
    />
  );
}
