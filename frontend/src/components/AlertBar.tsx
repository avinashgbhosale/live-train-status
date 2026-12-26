import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link as RouterLink } from "react-router";

import { getTrainStatus } from "../api";
import { dayAndClock } from "../format";
import { useNow } from "../hooks";
import { checkAlert, expectedAt, saveAlert, signal, type StopAlert, useStopAlert } from "../stopAlert";

const REFRESH_MS = 60_000;
const CHECK_MS = 10_000;

function ActiveAlert({ alert }: { alert: StopAlert }) {
  const { train, date, station, minutes, message } = alert;
  const now = useNow(CHECK_MS);
  const { data, error } = useQuery({
    queryKey: ["alert status", train.number, date],
    queryFn: ({ signal: abort }) => getTrainStatus(train.number, date, abort),
    enabled: !message,
    networkMode: "always",
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: "always",
  });

  const due = !message && data ? checkAlert(alert, data, now) : null;
  useEffect(() => {
    if (!due) return;
    signal(due);
    saveAlert({ ...alert, message: due });
  }, [alert, due]);

  const stop = data?.stops.find(({ code }) => code === station.code);
  const expected = stop && expectedAt(stop);
  return (
    <Alert
      severity={message || error ? "warning" : "info"}
      variant={message ? "filled" : "standard"}
      role={message ? "alert" : "status"}
      action={
        <Button color="inherit" size="small" onClick={() => saveAlert(null)}>
          {message ? "Dismiss" : "Cancel alert"}
        </Button>
      }
      sx={{ mb: 2 }}
    >
      {message ?? `Alert set ${minutes} min before ${station.name}.${expected ? ` Expected ${dayAndClock(expected, now)}.` : ""}`}{" "}
      <Link component={RouterLink} to={`/train/${train.number}?date=${date}`} color="inherit">
        {train.number} {train.name}
      </Link>
      {!message && error && <Box>Could not check the train, so this alert may be late. {error.message}</Box>}
    </Alert>
  );
}

export function AlertBar() {
  const alert = useStopAlert();
  return alert && <ActiveAlert key={`${alert.train.number} ${alert.date} ${alert.station.code}`} alert={alert} />;
}
