import Typography from "@mui/material/Typography";

import type { TrainStatus } from "../api";
import { delayLabel, headline } from "../format";
import { useTrainStatus } from "../trainStatus";

function summary(status: TrainStatus) {
  const { state, stale, delay, position } = status;
  if (state === "running" && stale) return `${headline(status)}, no recent report`;
  if ((state === "running" || state === "arrived") && position) return `${headline(status)}, ${delayLabel(delay).toLowerCase()}`;
  return headline(status);
}

export function SavedTrainStatus({ number }: { number: string }) {
  const { data, isPending, isError } = useTrainStatus(number);
  let text = "Live status is not available";
  if (data) text = isError ? `${headline(data)}, could not refresh` : summary(data);
  else if (isPending) text = "Getting live status…";
  return (
    <Typography variant="body2" color="textSecondary" sx={{ mt: 0.25, overflowWrap: "anywhere" }}>
      {text}
    </Typography>
  );
}
