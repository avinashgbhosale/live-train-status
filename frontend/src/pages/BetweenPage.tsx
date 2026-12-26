import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { getTrainsBetween, type Journey, type Station } from "../api";
import { JourneyForm } from "../components/JourneyForm";
import { clock, dateLabel, duration, istNow, runDays } from "../format";
import { useNow, useTitle } from "../hooks";
import { HomePage } from "./HomePage";

function End({ time, station, day }: { time: string; station: Station; day?: string }) {
  return (
    <Box>
      <Typography sx={{ fontWeight: 600, fontSize: "1.25rem", lineHeight: 1.2 }}>
        {clock(time)}
        {day && (
          <Typography component="span" variant="body2" color="textSecondary">
            {" "}
            {day}
          </Typography>
        )}
      </Typography>
      <Typography variant="body2" color="textSecondary">
        {station.name.endsWith(station.code) ? station.name : `${station.name} ${station.code}`}
      </Typography>
    </Box>
  );
}

function JourneyCard({ journey, today }: { journey: Journey; today: string }) {
  const { number, name, from, to, departs, arrives, start_date: start } = journey;
  // A run that has not started yet has no live status, so those open the train's current run.
  const run = start && start <= today ? `?date=${start}` : "";
  const nextDay = arrives.slice(0, 10) !== departs.slice(0, 10);
  return (
    <Card component="li" variant="outlined">
      <CardActionArea
        component={Link}
        to={`/train/${number}${run}`}
        sx={{
          p: 2,
          display: "grid",
          gap: 1.5,
          alignItems: "start",
          gridTemplateColumns: { xs: "1fr 1fr", md: "minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr) 7rem" },
        }}
      >
        <Box sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
          <Typography sx={{ fontWeight: 600 }}>
            {number} {name}
          </Typography>
          <Typography variant="body2" color="textSecondary">
            {runDays(journey.run_days)}
          </Typography>
        </Box>
        <End time={departs} station={from} />
        <End time={arrives} station={to} day={nextDay ? dateLabel(arrives) : undefined} />
        <Typography variant="body2" color="textSecondary" sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
          {duration(journey.minutes)}
        </Typography>
      </CardActionArea>
    </Card>
  );
}

function JourneyList({ trains }: { trains: Journey[] }) {
  const now = istNow(useNow(60_000));
  const [showEarlier, setShowEarlier] = useState(false);
  const earlier = trains.filter((train) => train.departs.slice(0, 16) < now).length;
  const hidden = showEarlier ? 0 : earlier;
  return (
    <>
      {hidden > 0 && (
        <Button variant="outlined" color="inherit" size="small" onClick={() => setShowEarlier(true)} sx={{ mb: 1.25 }}>
          Show {hidden} due to leave earlier today
        </Button>
      )}
      {hidden === trains.length && <Typography>No more trains today. Try tomorrow.</Typography>}
      <Box component="ol" aria-label="Trains" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
        {trains.slice(hidden).map((train) => (
          <JourneyCard key={train.number} journey={train} today={now.slice(0, 10)} />
        ))}
      </Box>
    </>
  );
}

export function BetweenPage({ from, to, date }: { from: string; to: string; date: string | null }) {
  const [today] = useState(() => istNow(Date.now()).slice(0, 10));
  const day = date ?? today;
  const { data, error } = useQuery({
    queryKey: ["between", from, to, day],
    queryFn: ({ signal }) => getTrainsBetween(from, to, day, signal),
    staleTime: 60 * 60_000,
  });
  useTitle(data && `${data.from.name} to ${data.to.name}`);

  if (!data) {
    if (error) return <HomePage notice={error.message} />;
    return (
      <Box role="status" aria-label="Finding trains">
        {[90, 48, 100, 100, 100].map((height, index) => (
          <Skeleton key={index} variant="rounded" height={height} sx={{ mb: 1.5 }} />
        ))}
      </Box>
    );
  }

  const nearby = data.trains.some((train) => train.from.code !== data.from.code || train.to.code !== data.to.code);
  return (
    <>
      <JourneyForm from={data.from} to={data.to} date={data.date} />
      <Typography variant="h1" sx={{ mt: 3, mb: 0.5 }}>
        {data.from.name} to {data.to.name}
      </Typography>
      <Typography color="textSecondary" sx={{ mb: 2 }}>
        {dateLabel(data.date)}. Timetable times. Open a train for its live status.
        {nearby && " Some trains use a nearby station."}
      </Typography>
      {data.trains.length ? (
        <JourneyList trains={data.trains} />
      ) : (
        <Alert severity="info" variant="outlined">
          No direct trains on this day. Try another date or a larger station nearby.
        </Alert>
      )}
    </>
  );
}
