import Typography from "@mui/material/Typography";

import { headline, oldTimetable, summary } from "../format";
import { useTrainStatus } from "../trainStatus";

export function SavedTrainStatus({ number }: { number: string }) {
  const { data, isPending, isError } = useTrainStatus(number);
  let text = "Live status is not available";
  if (data) text = isError ? `${headline(data)}, could not refresh` : summary(data);
  else if (isPending) text = "Getting live status…";
  if (data?.old_timetable) text += `. ${oldTimetable(data.old_timetable)}`;
  return (
    <Typography variant="body2" color="textSecondary" sx={{ mt: 0.25, overflowWrap: "anywhere" }}>
      {text}
    </Typography>
  );
}
