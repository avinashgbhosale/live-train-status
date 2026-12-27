import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { type BoardTrain, getLateTrains, getStationBoard, type StationBoard } from "../api";
import { ClearButton } from "../components/ClearButton";
import { KeepPlace } from "../components/KeepPlace";
import { StationForm } from "../components/StationForm";
import { clock, delayLabel, oldTimetable } from "../format";
import { useTitle } from "../hooks";
import { rememberStation } from "../recentPlaces";
import { HomePage } from "./HomePage";

const REFRESH_MS = 2 * 60_000;
const LATE_REFRESH_MS = 5 * 60_000;

const runKey = ({ number, start_date }: BoardTrain) => `${number} ${start_date}`;

const dueTime = (train: BoardTrain) =>
  train.expected_arrival ?? train.expected_departure ?? train.arrival ?? train.departure ?? "";

/** The two lists overlap a little. The board is refreshed more often, so its row is the one to keep. */
function mergeTrains(board: BoardTrain[], late: BoardTrain[]) {
  const onBoard = new Set(board.map(runKey));
  return [...board, ...late.filter((train) => !onBoard.has(runKey(train)))].sort((a, b) =>
    dueTime(a).localeCompare(dueTime(b)),
  );
}

const wordsOf = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Whether each word typed begins a word of the train's number, name, or first or last station. */
function matches({ number, name, source, destination }: BoardTrain, typed: string) {
  const words = wordsOf([number, name, source.name, source.code, destination.name, destination.code].join(" "));
  return wordsOf(typed).every((start) => words.some((word) => word.startsWith(start)));
}

function lateSummary(pending: boolean, failed: boolean, late?: StationBoard) {
  if (pending) return "Checking for trains running more than 1 hour late…";
  if (!late) return "Trains more than 1 hour late could not be checked. If yours is missing, search for its number.";
  if (failed) return "Could not refresh trains more than 1 hour late. Showing the last ones found.";
  const missing = late.unchecked ? ` ${late.unchecked} of them could not be checked.` : "";
  return `Late trains planned up to 8 hours ago are included if they are still to come.${missing}`;
}

function Time({ label, planned, expected }: { label: string; planned: string | null; expected: string | null }) {
  const changed = expected && planned && clock(expected) !== clock(planned);
  return (
    <Box>
      <Typography variant="body2" color="textSecondary">
        {label}
      </Typography>
      {planned ? (
        <Typography sx={{ fontWeight: 600, fontSize: "1.25rem", lineHeight: 1.2 }}>
          {clock(expected ?? planned)}
          {changed && (
            <Typography component="s" variant="body2" color="textSecondary" sx={{ ml: 0.75 }}>
              {clock(planned)}
            </Typography>
          )}
        </Typography>
      ) : (
        <Typography color="textSecondary">{label === "Arrives" ? "Starts here" : "Ends here"}</Typography>
      )}
    </Box>
  );
}

function stateLabel({ state, delay }: BoardTrain) {
  if (state === "cancelled") return "Cancelled";
  if (state === "diverted") return "Diverted, will not call here";
  if (state === "planned") return "No live report";
  const lateness = delayLabel(delay ?? 0);
  return state === "at" ? `At the station, ${lateness.toLowerCase()}` : lateness;
}

function BoardCard({ train }: { train: BoardTrain }) {
  const { number, name, state, delay, platform } = train;
  const bad = state === "cancelled" || state === "diverted" || (delay ?? 0) > 0;
  let color = bad ? "error.main" : "success.main";
  if (state === "planned") color = "text.secondary";
  return (
    <Card component="li" variant="outlined">
      <CardActionArea
        component={Link}
        to={`/train/${number}?date=${train.start_date}`}
        sx={{
          p: 2,
          display: "grid",
          gap: 1.5,
          alignItems: "start",
          gridTemplateColumns: { xs: "1fr 1fr", md: "minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr)" },
        }}
      >
        <Box sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
          <Typography sx={{ fontWeight: 600 }}>
            {number} {name}
          </Typography>
          <Typography variant="body2" color="textSecondary">
            {train.source.name} to {train.destination.name}
          </Typography>
          {train.old_timetable && (
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {oldTimetable(train.old_timetable)}
            </Typography>
          )}
        </Box>
        <Time label="Arrives" planned={train.arrival} expected={train.expected_arrival} />
        <Time label="Departs" planned={train.departure} expected={train.expected_departure} />
        <Box sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
          <Typography sx={{ fontWeight: 600, color }}>{stateLabel(train)}</Typography>
          {!!platform && (
            <Typography variant="body2" color="textSecondary">
              Platform {platform}
            </Typography>
          )}
        </Box>
      </CardActionArea>
    </Card>
  );
}

function TrainList({ trains }: { trains: BoardTrain[] }) {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<string>(state?.filter ?? "");
  const input = useRef<HTMLInputElement>(null);
  const shown = trains.filter((train) => matches(train, filter));

  // Kept in the browser's history, so that going back from a train shows the same list.
  function saveFilter() {
    if (filter !== (state?.filter ?? "")) navigate(pathname, { replace: true, state: { filter } });
  }

  function clear() {
    setFilter("");
    input.current?.focus();
  }

  return (
    <>
      <TextField
        fullWidth
        label="Filter by train, first or last station"
        value={filter}
        inputRef={input}
        autoComplete="off"
        onChange={(event) => setFilter(event.target.value)}
        onBlur={saveFilter}
        slotProps={{ input: { endAdornment: filter && <ClearButton label="Clear filter" onClick={clear} /> } }}
        sx={{ mb: 1 }}
      />
      <Typography role="status" variant="body2" color="textSecondary" sx={{ mb: 1.5 }}>
        {shown.length < trains.length && `${shown.length} of `}
        {trains.length === 1 ? "1 train" : `${trains.length} trains`}
      </Typography>
      {!shown.length && (
        <Alert severity="info" variant="outlined">
          No train here matches. For trains that stop somewhere on the way, use Trains between stations.
        </Alert>
      )}
      <KeepPlace>
        <Box component="ol" aria-label="Trains" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
          {shown.map((train) => (
            <BoardCard key={runKey(train)} train={train} />
          ))}
        </Box>
      </KeepPlace>
    </>
  );
}

export function StationPage({ code }: { code: string }) {
  const { data, error } = useQuery({
    queryKey: ["board", code],
    queryFn: ({ signal }) => getStationBoard(code, signal),
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  });
  // Waits for the board, so that checking many more trains does not slow it down.
  const late = useQuery({
    queryKey: ["late", code],
    queryFn: ({ signal }) => getLateTrains(code, signal),
    enabled: !!data,
    staleTime: LATE_REFRESH_MS,
    refetchInterval: LATE_REFRESH_MS,
  });
  useTitle(data && `Trains at ${data.station.name}`);

  const station = data?.station;
  useEffect(() => {
    if (station) rememberStation(station);
  }, [station]);

  if (!data) {
    if (error) return <HomePage notice={error.message} />;
    return (
      <Box role="status" aria-label="Checking trains">
        <Typography sx={{ mb: 2 }}>Checking each train's live status. This can take 15 seconds.</Typography>
        {[90, 48, 100, 100, 100].map((height, index) => (
          <Skeleton key={index} variant="rounded" height={height} sx={{ mb: 1.5 }} />
        ))}
      </Box>
    );
  }

  const trains = mergeTrains(data.trains, late.data?.trains ?? []);

  return (
    <>
      <StationForm station={data.station} />
      <Typography variant="h1" sx={{ mt: 3, mb: 0.5 }}>
        Trains at {data.station.name}
      </Typography>
      <Typography color="textSecondary" sx={{ mb: 1 }}>
        Planned from 1 hour ago to 2 hours ahead, as of {clock(data.updated_at)}. Trains that have left are not shown.
      </Typography>
      <Typography role="status" color="textSecondary" sx={{ mb: 2 }}>
        {lateSummary(late.isPending, late.isError, late.data)}
      </Typography>
      {error && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          Could not refresh. {error.message}
        </Alert>
      )}
      {!data.complete && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          Some trains can be missing, including express trains. RailYatri has no train list for this station, so only
          trains found to or from 40 large stations are shown.
        </Alert>
      )}
      {data.unchecked > 0 && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          {data.unchecked === 1 ? "1 train is" : `${data.unchecked} trains are`} missing because live status did not load.
        </Alert>
      )}
      {trains.length > 0 && <TrainList trains={trains} />}
      {!trains.length && !late.isPending && (
        <Alert severity="info" variant="outlined">
          {data.complete ? "No trains are due here in the next 2 hours." : "No trains found for the next 2 hours."}
        </Alert>
      )}
    </>
  );
}
