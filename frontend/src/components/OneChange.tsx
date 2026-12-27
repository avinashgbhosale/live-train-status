import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { getOneChange, getRecentDelays, type Journey, type OneChangeJourney } from "../api";
import { dateLabel, duration, istNow } from "../format";
import { useNow } from "../hooks";
import { JourneyEnd } from "./JourneyEnd";

function Leg({ train, day, today }: { train: Journey; day: string; today: string }) {
  const { number, name, from, to, departs, arrives, start_date: start } = train;
  // A run that has not started yet has no live status, so those open the train's current run.
  const run = start && start <= today ? `?date=${start}` : "";
  const otherDay = (time: string) => (time.slice(0, 10) === day ? undefined : dateLabel(time));
  return (
    <CardActionArea
      component={Link}
      to={`/train/${number}${run}`}
      sx={{
        p: 2,
        display: "grid",
        gap: 1.5,
        alignItems: "start",
        gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr)" },
      }}
    >
      <Typography sx={{ fontWeight: 600, gridColumn: { xs: "1 / -1", md: "auto" } }}>
        {number} {name}
      </Typography>
      <JourneyEnd planned={departs} station={from} day={otherDay(departs)} />
      <JourneyEnd planned={arrives} station={to} day={otherDay(arrives)} />
    </CardActionArea>
  );
}

/** Whether the first train's runs from the last 4 days reached the change before the second was due to leave. */
function PastRuns({ journey }: { journey: OneChangeJourney }) {
  const [{ number, to }] = journey.trains;
  const { data, isError } = useQuery({
    queryKey: ["delays", number],
    queryFn: ({ signal }) => getRecentDelays(number, signal),
    staleTime: 10 * 60_000,
  });
  const delays = data?.runs.map((run) => run.delays[to.code]).filter((delay) => delay !== undefined) ?? [];
  const missed = delays.filter((delay) => delay > journey.wait).length;
  const worst = Math.max(0, ...delays);
  const runs = delays.length === 1 ? "1 recent run" : `${delays.length} recent runs`;
  let missedRuns = `${missed} of ${runs}`;
  if (missed === delays.length) missedRuns = missed === 1 ? runs : missed === 2 ? "both recent runs" : `all ${runs}`;
  let text = "Checking the first train's recent runs…";
  if (isError) text = "The first train's recent runs could not be checked.";
  else if (data && !delays.length) text = "No recent runs of the first train to compare.";
  else if (missed) text = `Risky: on ${missedRuns}, the first train arrived after the second was due to leave. It was up to ${duration(worst)} late.`;
  else if (data) text = `On ${runs}, the first train arrived in time for this change${worst ? `, up to ${duration(worst)} late` : ""}.`;
  if (data?.unchecked) text += ` ${data.unchecked === 1 ? "1 run" : `${data.unchecked} runs`} could not be checked.`;
  return (
    <Typography variant="body2" sx={missed ? { color: "error.main", fontWeight: 600 } : { color: "text.secondary" }}>
      {text}
    </Typography>
  );
}

function OneChangeCard({ journey, day, today }: { journey: OneChangeJourney; day: string; today: string }) {
  const [first, second] = journey.trains;
  return (
    <Card component="li" variant="outlined">
      <Typography sx={{ px: 2, pt: 2, fontWeight: 600 }}>
        {duration(journey.minutes)}, change at {first.to.name}
      </Typography>
      <Leg train={first} day={day} today={today} />
      <Box sx={{ px: 2, py: 1, bgcolor: "action.hover" }}>
        <Typography variant="body2">{duration(journey.wait)} between trains</Typography>
        <PastRuns journey={journey} />
      </Box>
      <Leg train={second} day={day} today={today} />
    </Card>
  );
}

/** Finds journeys with one change, but only when asked, as each search reads many timetables. */
export function OneChange({ from, to, day }: { from: string; to: string; day: string }) {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  // Kept in the browser's history, so that going back from a train shows the same list.
  const asked = state?.oneChange === true;
  const today = istNow(useNow(60_000)).slice(0, 10);
  const heading = useRef<HTMLHeadingElement>(null);
  const { data: known, error, isPending, isPaused, refetch } = useQuery({
    queryKey: ["one change", from, to, day],
    queryFn: ({ signal }) => getOneChange(from, to, day, signal),
    enabled: asked,
    staleTime: 10 * 60_000,
  });
  // An earlier search for the same route is still in the cache before the button is pressed.
  const data = asked ? known : undefined;

  function ask() {
    navigate(pathname + search, { replace: true, state: { oneChange: true } });
    heading.current?.focus({ preventScroll: true });
  }

  function tryAgain() {
    refetch();
    heading.current?.focus({ preventScroll: true });
  }

  let message = "";
  if (asked && isPending && isPaused) message = "No connection. The search will start when you are back online.";
  else if (asked && isPending) message = "Looking for journeys with one change. This can take 10 seconds…";
  else if (data?.journeys.length) message = "Timetable times. The two trains are not linked: if the first is late, the second will not wait. You may need a ticket for each.";
  else if (data) message = "No journey with one change was found through the large stations this app checks.";
  const unchecked = data?.unchecked ? " Some timetables could not be loaded, so journeys may be missing." : "";

  return (
    <Box component="section" sx={{ mt: 3 }}>
      <Typography ref={heading} variant="h2" tabIndex={-1} sx={{ mb: 1, outline: "none" }}>
        With one change
      </Typography>
      {!asked && (
        <Button variant="contained" onClick={ask}>
          Find journeys with one change
        </Button>
      )}
      <Typography role="status" color="textSecondary" sx={{ mb: message ? 2 : 0 }}>
        {message}
        {unchecked}
      </Typography>
      {asked && error && (
        <Alert severity="error" variant="outlined" action={<Button color="inherit" onClick={tryAgain}>Try again</Button>}>
          {error.message}
        </Alert>
      )}
      {!!data?.journeys.length && (
        <Box component="ol" aria-label="Journeys with one change" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
          {data.journeys.map((journey) => (
            <OneChangeCard key={journey.trains.map((train) => train.number + train.departs).join()} journey={journey} day={day} today={today} />
          ))}
        </Box>
      )}
    </Box>
  );
}
