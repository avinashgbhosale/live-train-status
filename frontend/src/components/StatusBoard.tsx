import BookmarkIcon from "@mui/icons-material/Bookmark";
import BookmarkBorderIcon from "@mui/icons-material/BookmarkBorder";
import RefreshIcon from "@mui/icons-material/Refresh";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import type { Position, Stop, TrainStatus } from "../api";
import { clock, delayLabel, detail, duration, headline, minutesSince, nextRun, oldTimetable, runDays } from "../format";
import { useNow } from "../hooks";
import { INK, YELLOW } from "../theme";
import { toggleSaved, useTrainList } from "../trainLists";
import { BusyButton } from "./BusyButton";
import { ShareButton } from "./ShareButton";

function NextStop({ stop, position }: { stop: Stop; position: Position | null }) {
  const distance = position ? `${Math.max(0, Math.round(stop.km - position.km))} km away, ` : "";
  return (
    <Typography>
      Next stop <b>{stop.name}</b>, {distance}expected {clock(stop.actual_arrival ?? stop.arrival)}
      {stop.delay !== null && ` (${delayLabel(stop.delay).toLowerCase()})`}
    </Typography>
  );
}

function Progress({ status }: { status: TrainStatus }) {
  const { position, total_km: total, source, destination } = status;
  const share = position && total ? Math.min(100, (position.km / total) * 100) : 0;
  let distance = total ? `${total} km` : "";
  if (position && total) distance = `${Math.round(position.km)} of ${total} km`;
  return (
    <Box sx={{ mt: 2.5 }}>
      <Box sx={{ position: "relative", height: 6, borderRadius: 3, bgcolor: "rgb(22 24 29 / .22)" }}>
        <Box sx={{ height: "100%", borderRadius: 3, bgcolor: INK }} style={{ width: `${share}%` }} />
        {position && (
          <Box
            sx={{
              position: "absolute",
              top: "50%",
              width: 18,
              height: 18,
              translate: "-50% -50%",
              borderRadius: "50%",
              bgcolor: "#fff",
              border: `5px solid ${INK}`,
            }}
            style={{ left: `${share}%` }}
          />
        )}
      </Box>
      <Box
        sx={{
          display: "grid",
          columnGap: 2,
          mt: 1.25,
          gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "minmax(0, 1fr) auto minmax(0, 1fr)" },
          overflowWrap: "anywhere",
        }}
      >
        <Typography sx={{ fontWeight: 500 }}>{source.name}</Typography>
        <Typography sx={{ textAlign: "center", gridRow: { xs: 2, sm: 1 }, gridColumn: { xs: "1 / -1", sm: 2 } }}>
          {distance}
        </Typography>
        <Typography sx={{ fontWeight: 500, textAlign: "right" }}>{destination.name}</Typography>
      </Box>
    </Box>
  );
}

function ReportAge({ status }: { status: TrainStatus }) {
  const now = useNow(15_000);
  if (!status.updated_at || status.state !== "running") return null;
  const minutes = minutesSince(status.updated_at, now);
  return (
    <Typography variant="body2" sx={{ mt: 1.5 }}>
      {status.stale
        ? `No new report for ${duration(minutes)}. The train may have moved since.`
        : `Reported ${minutes ? `${duration(minutes)} ago` : "just now"}. Refreshes every minute.`}
    </Typography>
  );
}

function RunningDays({ status }: { status: TrainStatus }) {
  const now = useNow(15_000);
  const { run_days: days, source } = status;
  if (!days.length) return null;
  const next = nextRun(status, now);
  return (
    <Typography sx={{ mt: 1 }}>
      {days.length === 7 ? "Runs daily" : `Runs on ${runDays(days)}`}
      {next && (
        <>
          . Next due to leave {source.name} at <b>{next}</b>
        </>
      )}
    </Typography>
  );
}

interface Props {
  status: TrainStatus;
  refreshing: boolean;
  onRefresh: () => void;
}

export function StatusBoard({ status, refreshing, onRefresh }: Props) {
  const saved = useTrainList("saved").some((train) => train.number === status.number);
  const { position, delay, next_stop: next } = status;
  const action = { color: INK, borderColor: INK, "&:hover": { bgcolor: "rgb(22 24 29 / .1)" } };
  return (
    <Paper
      component="section"
      elevation={0}
      sx={{ bgcolor: YELLOW, color: INK, border: `3px solid ${INK}`, p: { xs: 2, md: 3 } }}
    >
      <Stack
        direction={{ xs: "column", sm: "row" }}
        sx={{ justifyContent: "space-between", alignItems: "flex-start", gap: 1.5 }}
      >
        <Typography variant="h1" sx={{ fontSize: "1.5rem" }}>
          {status.number} {status.name}
        </Typography>
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, flexShrink: 0 }}>
          <Button
            variant="outlined"
            size="small"
            aria-pressed={saved}
            startIcon={saved ? <BookmarkIcon /> : <BookmarkBorderIcon />}
            onClick={() => toggleSaved(status)}
            sx={action}
          >
            {saved ? "Saved" : "Save"}
          </Button>
          <ShareButton status={status} sx={action} />
          <BusyButton
            variant="outlined"
            size="small"
            startIcon={<RefreshIcon />}
            busy={refreshing}
            onClick={onRefresh}
            sx={action}
          >
            Refresh
          </BusyButton>
        </Stack>
      </Stack>
      <Typography
        component="p"
        variant="h1"
        sx={{ fontSize: "clamp(1.875rem, 5vw, 2.75rem)", mt: 2, mb: 0.75 }}
      >
        {headline(status)}
      </Typography>
      <Typography component="div">
        {position && (
          <Chip
            size="small"
            label={delayLabel(delay)}
            sx={{
              mr: 1,
              color: "#fff",
              bgcolor: delay > 0 ? "#a3160f" : "#0e5c2d",
              borderRadius: 1.25,
              fontSize: "1rem",
              fontWeight: 600,
            }}
          />
        )}
        {detail(status)}
      </Typography>
      {next && <NextStop stop={next} position={position} />}
      {status.alert && <Typography sx={{ fontWeight: 600 }}>{status.alert}</Typography>}
      {status.old_timetable && (
        <Typography sx={{ fontWeight: 600, mt: 1 }}>
          {oldTimetable(status.old_timetable)} Check with the station or call 139.
        </Typography>
      )}
      <RunningDays status={status} />
      <Progress status={status} />
      <ReportAge status={status} />
    </Paper>
  );
}
