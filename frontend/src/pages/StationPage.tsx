import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { type BoardTrain, getStationBoard } from "../api";
import { StationForm } from "../components/StationForm";
import { clock, delayLabel } from "../format";
import { useTitle } from "../hooks";
import { HomePage } from "./HomePage";

const REFRESH_MS = 2 * 60_000;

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

export function StationPage({ code }: { code: string }) {
  const { data, error } = useQuery({
    queryKey: ["board", code],
    queryFn: ({ signal }) => getStationBoard(code, signal),
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  });
  useTitle(data && `Trains at ${data.station.name}`);

  if (!data) {
    if (error) return <HomePage notice={error.message} />;
    return (
      <Box role="status" aria-label="Checking trains">
        <Typography sx={{ mb: 2 }}>Checking each train's live status. This can take 10 seconds.</Typography>
        {[90, 48, 100, 100, 100].map((height, index) => (
          <Skeleton key={index} variant="rounded" height={height} sx={{ mb: 1.5 }} />
        ))}
      </Box>
    );
  }

  return (
    <>
      <StationForm station={data.station} />
      <Typography variant="h1" sx={{ mt: 3, mb: 0.5 }}>
        Trains at {data.station.name}
      </Typography>
      <Typography color="textSecondary" sx={{ mb: 2 }}>
        Planned from 1 hour ago to 2 hours ahead, as of {clock(data.updated_at)}. Trains that have left are not shown.
        If yours is later than that, search for its number.
      </Typography>
      {error && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          Could not refresh. {error.message}
        </Alert>
      )}
      {data.unchecked > 0 && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          {data.unchecked === 1 ? "1 train is" : `${data.unchecked} trains are`} missing because live status did not load.
        </Alert>
      )}
      {data.trains.length ? (
        <Box component="ol" aria-label="Trains" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
          {data.trains.map((train) => (
            <BoardCard key={`${train.number} ${train.start_date}`} train={train} />
          ))}
        </Box>
      ) : (
        <Alert severity="info" variant="outlined">
          No trains are due here in the next 2 hours.
        </Alert>
      )}
    </>
  );
}
