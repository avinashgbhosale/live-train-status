import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Fragment, useState } from "react";

import type { Stop, TrainStatus } from "../api";
import { clock, dateLabel, stopNote } from "../format";
import { INK, YELLOW } from "../theme";
import type { Trip } from "../trip";

const EARLIER_STOPS_SHOWN = 2;
const INDENT = "28px";
const LINE = {
  content: '""',
  position: "absolute",
  left: 7,
  top: 0,
  bottom: 0,
  width: 3,
};
const PASSED = ["departed", "unreported", "skipped"];

function Times({ label, planned, actual }: { label: string; planned: string | null; actual: string | null }) {
  if (!planned) return <span />;
  const late = actual !== null && actual > planned;
  let color = "text.primary";
  if (actual) color = late ? "error.main" : "success.main";
  return (
    <Box sx={{ fontSize: "0.9375rem", lineHeight: 1.35 }}>
      <Box sx={{ color: "text.secondary", fontSize: "0.8125rem" }}>{label}</Box>
      <Box sx={{ color, fontWeight: actual ? 600 : 400 }}>{clock(actual ?? planned)}</Box>
      {late && (
        <Box component="s" sx={{ color: "text.secondary" }}>
          {clock(planned)}
        </Box>
      )}
    </Box>
  );
}

interface StopRowProps {
  stop: Stop;
  first: boolean;
  last: boolean;
  /** What the user does here, on their own stops. */
  mine?: string;
}

function StopRow({ stop, first, last, mine }: StopRowProps) {
  const passed = PASSED.includes(stop.status);
  const at = stop.status === "at";
  const meta = [stop.platform ? `Platform ${stop.platform}` : null, `${stop.km} km`, stopNote(stop)];
  return (
    <Box
      component="li"
      aria-current={at ? "location" : undefined}
      sx={{
        position: "relative",
        display: "grid",
        gridTemplateColumns: { xs: "minmax(0, 1fr) 4rem 4rem", md: "minmax(0, 1fr) 5.25rem 5.25rem" },
        columnGap: 1,
        py: 1,
        pl: INDENT,
        "&::before": {
          ...LINE,
          bgcolor: passed ? "primary.main" : "divider",
          ...(first && { top: 18 }),
          ...(last && { bottom: "calc(100% - 18px)" }),
        },
        "&::after": {
          content: '""',
          position: "absolute",
          left: 2,
          top: 13,
          width: 13,
          height: 13,
          boxSizing: "border-box",
          borderRadius: "50%",
          border: "3px solid",
          borderColor: at ? INK : passed ? "primary.main" : "divider",
          bgcolor: at ? YELLOW : stop.status === "departed" ? "primary.main" : "background.paper",
          boxShadow: at ? `0 0 0 3px ${YELLOW}` : "none",
        },
      }}
    >
      <Box>
        <Typography
          sx={{
            fontWeight: 600,
            overflowWrap: "anywhere",
            textDecoration: stop.status === "skipped" ? "line-through" : "none",
          }}
        >
          {stop.name}{" "}
          <Typography component="span" variant="body2" color="textSecondary">
            {stop.code}
          </Typography>
        </Typography>
        <Typography variant="body2" color="textSecondary">
          {meta.filter(Boolean).join(" · ")}
        </Typography>
        {mine && (
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {mine}
          </Typography>
        )}
      </Box>
      <Times label="Arrives" planned={stop.arrival} actual={stop.actual_arrival} />
      <Times label="Departs" planned={stop.departure} actual={stop.actual_departure} />
    </Box>
  );
}

function TrainMarker({ near }: { near: string }) {
  return (
    <Box
      component="li"
      aria-current="location"
      sx={{
        position: "relative",
        py: 1,
        pl: INDENT,
        "&::before": {
          ...LINE,
          background: (theme) =>
            `linear-gradient(${theme.vars?.palette.primary.main} 50%, ${theme.vars?.palette.divider} 50%)`,
        },
        "&::after": {
          content: '""',
          position: "absolute",
          left: 0,
          top: "calc(50% - 9px)",
          width: 17,
          height: 17,
          boxSizing: "border-box",
          borderRadius: "50%",
          bgcolor: YELLOW,
          border: `4px solid ${INK}`,
        },
      }}
    >
      <Box
        component="span"
        sx={{ display: "inline-block", bgcolor: YELLOW, color: INK, borderRadius: 1, px: 1.25, py: 0.25, fontWeight: 600 }}
      >
        Train is near {near}
      </Box>
    </Box>
  );
}

const dayOf = (stop: Stop) => (stop.arrival ?? stop.departure ?? "").slice(0, 10);

export function StationTimeline({ status, trip }: { status: TrainStatus; trip: Trip | null }) {
  const [showEarlier, setShowEarlier] = useState(false);
  const { stops, position, state } = status;
  const running = state === "running";
  const firstAhead = stops.findIndex((stop) => stop.status === "at" || stop.status === "upcoming");
  const earlier = running ? firstAhead - EARLIER_STOPS_SHOWN : 0;
  const hidden = earlier > 1 && !showEarlier ? earlier : 0;

  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {hidden > 0 && (
        <Box component="li" sx={{ pl: INDENT, pb: 1 }}>
          <Button variant="outlined" color="inherit" size="small" onClick={() => setShowEarlier(true)}>
            Show {hidden} earlier stations
          </Button>
        </Box>
      )}
      {stops.slice(hidden).map((stop, offset) => {
        const index = hidden + offset;
        const day = dayOf(stop);
        const mine = stop === trip?.on ? "You get on here" : stop === trip?.off ? "You get off here" : undefined;
        return (
          <Fragment key={`${stop.code} ${stop.km}`}>
            {running && position && index === firstAhead && stop.status === "upcoming" && (
              <TrainMarker near={position.station.name} />
            )}
            {day && (offset === 0 || day !== dayOf(stops[index - 1])) && (
              <Typography
                component="li"
                color="textSecondary"
                sx={{ fontWeight: 600, fontSize: "0.9375rem", pl: INDENT, pt: 1, pb: 0.5 }}
              >
                {dateLabel(day)}
              </Typography>
            )}
            <StopRow stop={stop} first={index === 0} last={index === stops.length - 1} mine={mine} />
          </Fragment>
        );
      })}
    </Box>
  );
}
