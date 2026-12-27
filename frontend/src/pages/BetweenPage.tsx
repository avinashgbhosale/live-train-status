import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import {
  getLiveBetween,
  getTrainsBetween,
  getUnlistedTrains,
  type Journey,
  type LiveBetween,
  type LiveTimes,
  type UnlistedTrains,
} from "../api";
import { JourneyEnd } from "../components/JourneyEnd";
import { JourneyForm } from "../components/JourneyForm";
import { KeepPlace } from "../components/KeepPlace";
import { OneChange } from "../components/OneChange";
import { dateLabel, delayLabel, duration, istNow, oldTimetable, runDays } from "../format";
import { useNow, useTitle } from "../hooks";
import { rememberRoute } from "../recentPlaces";
import { type Sort, sortRows, SORTS } from "../sortTrains";
import { journeyLink } from "../trip";
import { HomePage } from "./HomePage";

const CLASSES = { SL: "Sleeper (SL)", "3A": "Third AC (3A)", "2A": "Second AC (2A)" };

const LIVE_REFRESH_MS = 2 * 60_000;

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

interface CardProps {
  journey: Journey;
  live?: LiveTimes;
  /** The date the list is for. Times on another date are shown with it. */
  day: string;
  now: string;
}

function JourneyCard({ journey, live, day, now }: CardProps) {
  const { number, name, from, to, departs, arrives } = journey;
  const otherDay = (time: string) => (time.slice(0, 10) === day ? undefined : dateLabel(time));
  return (
    <Card component="li" variant="outlined">
      <CardActionArea
        component={Link}
        to={journeyLink(journey, now.slice(0, 10))}
        sx={{
          p: 2,
          display: "grid",
          gap: 1.5,
          alignItems: "start",
          gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.1fr)" },
        }}
      >
        <Box sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
          <Typography sx={{ fontWeight: 600 }}>
            {number} {name}
          </Typography>
          <Typography variant="body2" color="textSecondary">
            {runDays(journey.run_days)}
          </Typography>
          {journey.unconfirmed && (
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              Special train that may not run. Check with the station or call 139.
            </Typography>
          )}
          {journey.old_timetable && (
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {oldTimetable(journey.old_timetable)}
            </Typography>
          )}
          {departs.slice(0, 10) < day && (
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              Yesterday's train, planned for {dateLabel(departs)}
            </Typography>
          )}
        </Box>
        <JourneyEnd
          planned={departs}
          expected={live?.expected_departure}
          station={from}
          day={otherDay(live?.expected_departure ?? departs)}
        />
        <JourneyEnd
          planned={arrives}
          expected={live?.expected_arrival}
          station={to}
          day={otherDay(live?.expected_arrival ?? arrives)}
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

interface ChoiceProps {
  label: string;
  value: string;
  options: Record<string, string>;
  onChoose: (value: string) => void;
}

function Choice({ label, value, options, onChoose }: ChoiceProps) {
  return (
    <TextField
      select
      size="small"
      label={label}
      value={value}
      onChange={(event) => onChoose(event.target.value)}
      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
      sx={{ width: 180 }}
    >
      {Object.entries(options).map(([key, text]) => (
        <MenuItem key={key} value={key}>
          {text}
        </MenuItem>
      ))}
    </TextField>
  );
}

interface ListProps {
  trains: Journey[];
  day: string;
  live: Record<string, LiveTimes>;
  yesterday: LiveBetween["yesterday"];
  checking: boolean;
}

function JourneyList({ trains: all, day, live, yesterday: before, checking }: ListProps) {
  const now = istNow(useNow(60_000));
  const list = useRef<HTMLOListElement>(null);
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  // Kept in the browser's history, so that going back from a train shows the same list.
  const showEarlier = state?.showEarlier === true;
  const sort: Sort = state?.sort ?? "departure";
  const travelClass: string = state?.travelClass ?? "";
  const hasClass = ({ classes }: Journey) => !travelClass || !!classes?.includes(travelClass);
  const trains = all.filter(hasClass);
  const yesterday = (before ?? []).filter(hasClass);
  const canStillLeave = ({ number, departs }: Journey) =>
    departs.slice(0, 16) >= now || ["at", "expected"].includes(live[number]?.state ?? "");
  const shown = showEarlier ? trains : trains.filter(canStillLeave);
  const hidden = trains.length - shown.length;

  const unknownClass = all.filter((train) => !train.classes && (showEarlier || canStillLeave(train))).length;

  const rows = sortRows(
    [
      ...yesterday.map((journey) => ({ journey, live: journey.live })),
      ...shown.map((journey) => ({ journey, live: live[journey.number] })),
    ],
    sort,
  );

  const remember = (change: { showEarlier: true } | { sort: string } | { travelClass: string }) =>
    navigate(pathname + search, { replace: true, state: { ...state, ...change } });

  function showAll() {
    remember({ showEarlier: true });
    list.current?.focus({ preventScroll: true });
  }

  return (
    <>
      {hidden > 0 && (
        <Button variant="outlined" color="inherit" size="small" onClick={showAll} sx={{ mb: 1.25 }}>
          Show {hidden} due to leave earlier today
        </Button>
      )}
      {(rows.length > 1 || travelClass) && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, mt: 0.5, mb: 1.5 }}>
          <Choice label="Sort by" value={sort} options={SORTS} onChoose={(value) => remember({ sort: value })} />
          <Choice
            label="Class"
            value={travelClass}
            options={{ "": "Any class", ...CLASSES }}
            onChoose={(value) => remember({ travelClass: value })}
          />
        </Box>
      )}
      <Typography role="status" variant="body2" color="textSecondary" sx={{ mb: travelClass ? 1.5 : 0 }}>
        {travelClass &&
          `${rows.length === 1 ? "1 train" : `${rows.length} trains`} listed with this class. Check it when you book.${
            unknownClass ? ` ${unknownClass} more not shown, because their classes are not known.` : ""
          }`}
      </Typography>
      {!rows.length && !travelClass && !checking && <Typography>No more trains today. Try tomorrow.</Typography>}
      <KeepPlace>
        <Box component="ol" ref={list} tabIndex={-1} aria-label="Trains" sx={{ outline: "none", listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
          {rows.map((row) => (
            <JourneyCard key={`${row.journey.number} ${row.journey.departs}`} {...row} day={day} now={now} />
          ))}
        </Box>
      </KeepPlace>
    </>
  );
}

const inOrder = (a: Journey, b: Journey) => a.departs.localeCompare(b.departs) || a.arrives.localeCompare(b.arrives);

function unlistedSummary(pending: boolean, failed: boolean, unlisted?: UnlistedTrains) {
  if (pending) return "Checking for trains missing from this list…";
  if (!unlisted) return "Some trains can be missing, because the check for them failed.";
  if (failed) return "Could not refresh the check for missing trains.";
  if (!unlisted.complete) return "Some trains can be missing, because RailYatri has no train list for one of these stations.";
  const { unchecked, without_live: withoutLive } = unlisted;
  return [
    unchecked && `Some trains can be missing, because ${unchecked} could not be checked.`,
    withoutLive && `Live times could not be loaded for ${withoutLive} of these trains.`,
  ]
    .filter(Boolean)
    .join(" ");
}

const YESTERDAY_UNCHECKED = "Late trains from yesterday could not be checked.";

function liveSummary(failed: boolean, live?: LiveBetween) {
  if (!live) return "Live times could not be loaded, so these are timetable times.";
  if (failed) return "Could not refresh. Showing the last live times.";
  const { unchecked, yesterday } = live;
  const missing = unchecked ? ` ${unchecked} could not be checked.` : "";
  return `Live times for trains due from 8 hours ago to 3 hours ahead, timetable times for the rest.${missing}${
    yesterday ? "" : ` ${YESTERDAY_UNCHECKED}`
  }`;
}

export function BetweenPage({ from, to, date }: { from: string; to: string; date: string | null }) {
  const [today] = useState(() => istNow(Date.now()).slice(0, 10));
  const day = date ?? today;
  const { data, error } = useQuery({
    queryKey: ["between", from, to, day],
    queryFn: ({ signal }) => getTrainsBetween(from, to, day, signal),
    staleTime: 60 * 60_000,
  });
  const isToday = data?.date === today;
  const live = useQuery({
    queryKey: ["live between", from, to],
    queryFn: ({ signal }) => getLiveBetween(from, to, signal),
    enabled: isToday,
    staleTime: LIVE_REFRESH_MS,
    refetchInterval: LIVE_REFRESH_MS,
  });
  // Waits for the list, so that checking many more trains does not slow it down.
  const unlisted = useQuery({
    queryKey: ["unlisted", from, to, day],
    queryFn: ({ signal }) => getUnlistedTrains(from, to, day, signal),
    enabled: !!data,
    staleTime: isToday ? LIVE_REFRESH_MS : 60 * 60_000,
    refetchInterval: isToday && LIVE_REFRESH_MS,
  });
  const current = live.data?.date === data?.date ? live.data : undefined;
  useTitle(data && `${data.from.name} to ${data.to.name}`);

  useEffect(() => {
    if (data) rememberRoute(data);
  }, [data]);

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

  const extra = unlisted.data?.trains ?? [];
  const listed = new Set(data.trains.map(({ number }) => number));
  const trains = [...data.trains, ...extra.filter(({ number }) => !listed.has(number))].sort(inOrder);
  const extraTimes = Object.fromEntries(extra.flatMap((train) => (train.live ? [[train.number, train.live]] : [])));
  const hasTrains = trains.length > 0 || !!current?.yesterday?.length;
  const checkingLive = isToday && live.isPending;
  const checking = checkingLive || unlisted.isPending;
  let summary = "";
  if (checkingLive) summary = "Checking live times…";
  else if (isToday && hasTrains) summary = liveSummary(live.isError, current);
  else if (isToday && (live.isError || !current?.yesterday)) summary = YESTERDAY_UNCHECKED;
  const gaps = unlistedSummary(unlisted.isPending, unlisted.isError, unlisted.data);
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
      {summary && (
        <Typography role="status" color="textSecondary" sx={{ mb: 2 }}>
          {summary}
        </Typography>
      )}
      <Typography role="status" color="textSecondary" sx={{ mb: gaps ? 2 : 0 }}>
        {gaps}
      </Typography>
      {hasTrains ? (
        <JourneyList
          trains={trains}
          day={data.date}
          live={isToday ? { ...extraTimes, ...current?.trains } : {}}
          yesterday={isToday ? (current?.yesterday ?? null) : null}
          checking={checking}
        />
      ) : checking ? null : (
        <Alert severity="info" variant="outlined">
          No direct trains on this day. Try another date or a larger station nearby.
        </Alert>
      )}
      {!checking && !current?.yesterday?.length && trains.every((train) => train.unconfirmed) && (
        <OneChange from={data.from.code} to={data.to.code} day={data.date} />
      )}
    </>
  );
}
