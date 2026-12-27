import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { Link } from "react-router";

import { type DistrictTrain, type DistrictTrains, getDistrict, getDistricts, getDistrictTrains } from "../api";
import { DistrictForm } from "../components/DistrictForm";
import { KeepPlace } from "../components/KeepPlace";
import { clock, delayLabel, duration, minutesSince, oldTimetable, positionLabel } from "../format";
import { useNow, useTitle } from "../hooks";

const DistrictMap = lazy(() => import("../components/DistrictMap"));

const REFRESH_MS = 3 * 60_000;

const plural = (count: number, one: string, many: string) => (count === 1 ? `1 ${one}` : `${count} ${many}`);

function TrainCard({ train }: { train: DistrictTrain }) {
  const now = useNow(15_000);
  const { number, name, position, next_stop: next } = train;
  const delay = train.delay ?? 0;
  const minutes = train.updated_at === null ? null : minutesSince(train.updated_at, now);
  return (
    <Card component="li" variant="outlined">
      <CardActionArea
        component={Link}
        to={`/train/${number}?date=${train.start_date}`}
        sx={{
          p: 2,
          display: "grid",
          columnGap: 1.5,
          rowGap: 1,
          alignItems: "start",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1.2fr) minmax(0, 1fr)" },
        }}
      >
        <Box>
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
        <Box>
          {position && (
            <Typography sx={{ fontWeight: 600, color: delay > 0 ? "error.main" : "success.main" }}>
              {positionLabel(position)}, {delayLabel(delay).toLowerCase()}
            </Typography>
          )}
          {next && (
            <Typography variant="body2">
              Next stop {next.name}
              {next.expected && `, expected ${clock(next.expected)}`}
            </Typography>
          )}
          <Typography variant="body2" color="textSecondary">
            {minutes === null && "No live report"}
            {minutes !== null && (minutes ? `Reported ${duration(minutes)} ago` : "Reported just now")}
          </Typography>
        </Box>
      </CardActionArea>
    </Card>
  );
}

function TrainCards({ label, trains }: { label: string; trains: DistrictTrain[] }) {
  return (
    <KeepPlace>
      <Box component="ol" aria-label={label} sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
        {trains.map((train) => (
          <TrainCard key={`${train.number} ${train.start_date}`} train={train} />
        ))}
      </Box>
    </KeepPlace>
  );
}

function Results({ data }: { data: DistrictTrains }) {
  const { trains, unreported, unchecked, stations_unchecked: stations } = data;
  return (
    <>
      {(unchecked > 0 || stations > 0) && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          Some trains can be missing.
          {unchecked > 0 && ` Live status did not load for ${plural(unchecked, "train", "trains")}.`}
          {stations > 0 && ` The list of trains did not load for ${plural(stations, "station", "stations")}.`}
        </Alert>
      )}
      {trains.length > 0 && <TrainCards label="Trains on the map" trains={trains} />}
      {unreported.length > 0 && (
        <Box component="section" sx={{ mt: 4 }}>
          <Typography variant="h2" gutterBottom>
            Planned to be here, no recent report
          </Typography>
          <Typography color="textSecondary" sx={{ mb: 1.5 }}>
            They are not on the map. Their timetable and last known delay put them in this district now, but there is no
            report from the last hour.
          </Typography>
          <TrainCards label="Trains without a recent report" trains={unreported} />
        </Box>
      )}
    </>
  );
}

function DistrictTrainsView({ id }: { id: string }) {
  const place = useQuery({
    queryKey: ["district", id],
    queryFn: ({ signal }) => getDistrict(id, signal),
    staleTime: Infinity,
  });
  const { data, error } = useQuery({
    queryKey: ["district trains", id],
    queryFn: ({ signal }) => getDistrictTrains(id, signal),
    enabled: !!place.data,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  });
  const district = place.data;
  useTitle(district && `Trains in ${district.name}, ${district.state}`);

  if (place.error)
    return (
      <Alert severity="error" variant="outlined" sx={{ mt: 3 }}>
        {place.error.message}
      </Alert>
    );
  if (!district) return <Skeleton variant="rounded" height={300} sx={{ mt: 3 }} />;

  let summary = "Checking each train due in this district. This can take 30 seconds, or about a minute around Mumbai.";
  if (data) {
    const found = data.trains.length ? plural(data.trains.length, "train", "trains") : "No trains";
    summary = `${found} with a report from the last hour, as of ${clock(data.updated_at)}. Places on the map are estimates.`;
  } else if (error) summary = "";

  return (
    <>
      <Typography variant="h1" sx={{ mt: 3, mb: 0.5 }}>
        Trains in {district.name}
      </Typography>
      <Typography role="status" color="textSecondary" sx={{ mb: 2 }}>
        {summary}
      </Typography>
      {error && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          {data ? "Could not refresh." : "Could not check the trains."} {error.message}
        </Alert>
      )}
      <Box component="section" aria-label="Map" sx={{ mb: 2 }}>
        <Suspense fallback={<Skeleton variant="rounded" sx={{ height: { xs: 300, md: "min(62vh, 560px)" } }} />}>
          <DistrictMap district={district} trains={data?.trains ?? []} />
        </Suspense>
      </Box>
      {data && <Results data={data} />}
      {!data && !error && [1, 2, 3].map((row) => <Skeleton key={row} variant="rounded" height={90} sx={{ mb: 1.25 }} />)}
    </>
  );
}

function Intro() {
  useTitle("Trains in a district");
  return (
    <>
      <Typography variant="h1" sx={{ mt: 1, mb: 1 }}>
        Trains in a district
      </Typography>
      <Typography color="textSecondary" sx={{ mb: 2 }}>
        Districts without a railway station are left out. The boundaries are from 2021, so newer districts are missing.
      </Typography>
    </>
  );
}

export function DistrictPage({ id }: { id?: string }) {
  const { data: districts, error } = useQuery({
    queryKey: ["districts"],
    queryFn: ({ signal }) => getDistricts(signal),
    staleTime: Infinity,
  });
  return (
    <>
      {!id && <Intro />}
      {error && (
        <Alert severity="error" variant="outlined">
          The list of districts did not load. {error.message}
        </Alert>
      )}
      {!districts && !error && <Skeleton variant="rounded" height={90} />}
      {districts && <DistrictForm districts={districts} district={districts.find((one) => one.id === id)} />}
      {id && <DistrictTrainsView id={id} />}
    </>
  );
}
