import ShareIcon from "@mui/icons-material/Share";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import type { SxProps } from "@mui/material/styles";
import { useState } from "react";

import type { TrainStatus } from "../api";
import { share, shareLink } from "../share";

export function ShareButton({ status, sx }: { status: TrainStatus; sx: SxProps }) {
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const [presses, setPresses] = useState(0);

  async function onShare() {
    const result = await share(status);
    if (result === "shared") return;
    setMessage(result === "copied" ? "Status and link copied" : `Could not copy. The link is ${shareLink(status)}`);
    setOpen(true);
    setPresses((count) => count + 1);
  }

  return (
    <>
      <Button variant="outlined" size="small" startIcon={<ShareIcon />} onClick={onShare} sx={sx}>
        Share
      </Button>
      <Snackbar
        key={presses} // A new message restarts the time it stays open.
        open={open}
        message={message}
        autoHideDuration={message.startsWith("Could") ? 20_000 : 4_000}
        onClose={(_, reason) => reason !== "clickaway" && setOpen(false)}
        slotProps={{ content: { sx: { overflowWrap: "anywhere" } } }}
      />
    </>
  );
}
