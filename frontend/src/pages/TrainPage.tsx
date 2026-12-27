import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { lazy, Suspense, useEffect } from "react";

import { AlertForm } from "../components/AlertForm";
import { RecentDelays } from "../components/RecentDelays";
import { RunPicker } from "../components/RunPicker";
import { StationTimeline } from "../components/StationTimeline";
import { StatusBoard } from "../components/StatusBoard";
import { YourTrip } from "../components/YourTrip";
import { headline } from "../format";
import { useTitle } from "../hooks";
import { rememberTrain } from "../trainLists";
import { useTrainStatus } from "../trainStatus";
import { findTrip } from "../trip";
import { HomePage } from "./HomePage";

const RouteMap = lazy(() => import("../components/RouteMap"));

const columns = {
  display: "grid",
  gap: 2.5,
  alignItems: "start",
  gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1.15fr) minmax(0, 1fr)" },
};

interface Props {
  number: string;
  date: string | null;
  /** The codes of the stations where the user gets on and off, if the train was opened from a route. */
  from: string | null;
  to: string | null;
  /** The station whose recent delays are shown, if any. */
  delaysAt: string | null;
  onDelaysAt: (code: string) => void;
}

export function TrainPage({ number, date, from, to, delaysAt, onDelaysAt }: Props) {
  const { data, error, isFetching, refetch } = useTrainStatus(number, date);
  useTitle(data && `${data.number} ${headline(data)}`);

  const name = data?.name;
  useEffect(() => {
    if (name) rememberTrain({ number, name });
  }, [number, name]);

  if (!data) {
    if (error) return <HomePage notice={error.message} failed={number} />;
    return (
      <Box role="status" aria-label="Getting live status">
        <Skeleton variant="rounded" height={260} />
        <Skeleton variant="rounded" height={42} sx={{ my: 2 }} />
        <Box sx={columns}>
          <Skeleton variant="rounded" height={420} />
          <Skeleton variant="rounded" height={420} />
        </Box>
      </Box>
    );
  }

  const runs = data.state !== "cancelled" && data.state !== "not_running";
  const trip = runs ? findTrip(data.stops, from, to) : null;

  return (
    <>
      {error && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          Could not refresh. Showing the last status. {error.message}
        </Alert>
      )}
      <StatusBoard status={data} refreshing={isFetching} onRefresh={() => refetch()} />
      {trip && <YourTrip trip={trip} />}
      <RunPicker status={data} />
      <AlertForm status={data} usual={trip?.off.code} />
      <RecentDelays status={data} usual={to} station={delaysAt} onChoose={onDelaysAt} />
      <Box sx={columns}>
        <Paper component="section" variant="outlined" sx={{ p: { xs: 2, md: 2.5 }, order: { xs: 1, md: 0 } }}>
          <Typography variant="h2" gutterBottom>
            Stations
          </Typography>
          <StationTimeline status={data} trip={trip} />
        </Paper>
        {data.track.length > 1 && (
          <Paper
            component="section"
            variant="outlined"
            sx={{ p: { xs: 2, md: 2.5 }, position: { md: "sticky" }, top: 16 }}
          >
            <Typography variant="h2" gutterBottom>
              Route map
            </Typography>
            <Suspense fallback={<Skeleton variant="rounded" height={300} />}>
              <RouteMap status={data} />
            </Suspense>
          </Paper>
        )}
      </Box>
    </>
  );
}
