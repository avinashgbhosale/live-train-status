import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { getLiveBetween, getTrainsBetween, type Journey, type LiveBetween, type LiveTimes, type Station } from "../api";
import { JourneyForm } from "../components/JourneyForm";
import { KeepPlace } from "../components/KeepPlace";
import { clock, dateLabel, delayLabel, duration, istNow, runDays } from "../format";
import { useNow, useTitle } from "../hooks";
import { HomePage } from "./HomePage";

const LIVE_REFRESH_MS = 2 * 60_000;

interface EndProps {
  planned: string;
  expected?: string | null;
  station: Station;
  day?: string;
}

function End({ planned, expected, station, day }: EndProps) {
  return (
    <Box>
      <Typography sx={{ fontWeight: 600, fontSize: "1.25rem", lineHeight: 1.2 }}>
        {clock(expected ?? planned)}
        {expected && clock(expected) !== clock(planned) && (
          <Typography component="s" variant="body2" color="textSecondary" sx={{ ml: 0.75 }}>
            {clock(planned)}
          </Typography>
        )}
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

function liveLabel({ state, delay, expected_departure: expected }: LiveTimes, now: string) {
  if (state === "cancelled") return "Cancelled";
  if (state === "diverted") return "Diverted, misses your stations";
  if (state === "left") return "Already left";
  if (state === "planned") return "No live report";
  const lateness = delayLabel(delay ?? 0);
  if (state === "at") return `At the station, ${lateness.toLowerCase()}`;
  return expected && expected.slice(0, 16) < now ? "Was due, not reported as left" : lateness;
}

function LiveNote({ live, now }: { live: LiveTimes; now: string }) {
  const { state, delay, platform } = live;
  const bad = state === "cancelled" || state === "diverted" || (delay ?? 0) > 0;
  let color = bad ? "error.main" : "success.main";
  if (state === "planned" || state === "left") color = "text.secondary";
  return (
    <>
      <Typography sx={{ fontWeight: 600, color }}>{liveLabel(live, now)}</Typography>
      {!!platform && (state === "at" || state === "expected") && (
        <Typography variant="body2" color="textSecondary">
          Platform {platform}
        </Typography>
      )}
    </>
  );
}

function JourneyCard({ journey, live, now }: { journey: Journey; live?: LiveTimes; now: string }) {
  const { number, name, from, to, departs, arrives, start_date: start } = journey;
  // A run that has not started yet has no live status, so those open the train's current run.
  const run = start && start <= now.slice(0, 10) ? `?date=${start}` : "";
  const arrival = live?.expected_arrival ?? arrives;
  const nextDay = arrival.slice(0, 10) !== departs.slice(0, 10);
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
          gridTemplateColumns: { xs: "1fr 1fr", md: "minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.1fr)" },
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
        <End planned={departs} expected={live?.expected_departure} station={from} />
        <End
          planned={arrives}
          expected={live?.expected_arrival}
          station={to}
          day={nextDay ? dateLabel(arrival) : undefined}
        />
        <Box sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
          {live && <LiveNote live={live} now={now} />}
          <Typography variant="body2" color="textSecondary">
            Takes {duration(journey.minutes)}
          </Typography>
        </Box>
      </CardActionArea>
    </Card>
  );
}

interface ListProps {
  trains: Journey[];
  live?: LiveBetween["trains"];
  checking: boolean;
}

function JourneyList({ trains, live = {}, checking }: ListProps) {
  const now = istNow(useNow(60_000));
  const list = useRef<HTMLOListElement>(null);
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  // Kept in the browser's history, so that going back from a train shows the same list.
  const showEarlier = state?.showEarlier === true;
  const canStillLeave = ({ number, departs }: Journey) =>
    departs.slice(0, 16) >= now || ["at", "expected"].includes(live[number]?.state ?? "");
  const shown = showEarlier ? trains : trains.filter(canStillLeave);
  const hidden = trains.length - shown.length;

  function showAll() {
    navigate(pathname + search, { replace: true, state: { showEarlier: true } });
    list.current?.focus({ preventScroll: true });
  }

  return (
    <>
      {hidden > 0 && (
        <Button variant="outlined" color="inherit" size="small" onClick={showAll} sx={{ mb: 1.25 }}>
          Show {hidden} due to leave earlier today
        </Button>
      )}
      {!shown.length && !checking && <Typography>No more trains today. Try tomorrow.</Typography>}
      <KeepPlace>
        <Box component="ol" ref={list} tabIndex={-1} aria-label="Trains" sx={{ outline: "none", listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
          {shown.map((train) => (
            <JourneyCard key={train.number} journey={train} live={live[train.number]} now={now} />
          ))}
        </Box>
      </KeepPlace>
    </>
  );
}

function liveSummary(failed: boolean, live?: LiveBetween) {
  if (!live) return "Live times could not be loaded, so these are timetable times.";
  if (failed) return "Could not refresh. Showing the last live times.";
  const { unchecked } = live;
  const missing = unchecked ? ` ${unchecked} could not be checked.` : "";
  return `Live times for trains due from 8 hours ago to 3 hours ahead, timetable times for the rest.${missing}`;
}

export function BetweenPage({ from, to, date }: { from: string; to: string; date: string | null }) {
  const [today] = useState(() => istNow(Date.now()).slice(0, 10));
  const day = date ?? today;
  const { data, error } = useQuery({
    queryKey: ["between", from, to, day],
    queryFn: ({ signal }) => getTrainsBetween(from, to, day, signal),
    staleTime: 60 * 60_000,
  });
  const isToday = data?.date === today && data.trains.length > 0;
  const live = useQuery({
    queryKey: ["live between", from, to],
    queryFn: ({ signal }) => getLiveBetween(from, to, signal),
    enabled: isToday,
    staleTime: LIVE_REFRESH_MS,
    refetchInterval: LIVE_REFRESH_MS,
  });
  const current = live.data?.date === data?.date ? live.data : undefined;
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
        {dateLabel(data.date)}. {!isToday && "Timetable times. "}Open a train for its live status.
        {nearby && " Some trains use a nearby station."}
      </Typography>
      {isToday && (
        <Typography role="status" color="textSecondary" sx={{ mb: 2 }}>
          {live.isPending ? "Checking live times…" : liveSummary(live.isError, current)}
        </Typography>
      )}
      {data.trains.length ? (
        <JourneyList trains={data.trains} live={isToday ? current?.trains : undefined} checking={isToday && live.isPending} />
      ) : (
        <Alert severity="info" variant="outlined">
          No direct trains on this day. Try another date or a larger station nearby.
        </Alert>
      )}
    </>
  );
}
