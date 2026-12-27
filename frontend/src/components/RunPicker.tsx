import Box from "@mui/material/Box";
import ToggleButton from "@mui/material/ToggleButton";
import Typography from "@mui/material/Typography";
import { useNavigate, useSearchParams } from "react-router";

import type { TrainStatus } from "../api";
import { dateLabel } from "../format";
import { INK, YELLOW } from "../theme";

export function RunPicker({ status }: { status: TrainStatus }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  function open(date: string) {
    const next = new URLSearchParams(params);
    next.set("date", date);
    navigate(`/train/${status.number}?${next}`);
  }

  return (
    <Box
      component="nav"
      aria-label="Start date"
      sx={{ display: "flex", alignItems: "center", gap: 1, py: 2, px: "2px", overflowX: "auto", scrollbarWidth: "none" }}
    >
      <Typography color="textSecondary" sx={{ flexShrink: 0 }}>
        Started on
      </Typography>
      {status.dates.map(({ date, runs }, index) => {
        const selected = date === status.start_date;
        return (
          <ToggleButton
            key={date}
            value={date}
            size="small"
            selected={selected}
            disabled={!runs && !selected}
            onClick={() => open(date)}
            sx={{
              flexShrink: 0,
              px: 1.75,
              py: 0.5,
              color: "text.primary",
              bgcolor: "background.paper",
              "&.Mui-selected, &.Mui-selected:hover": { bgcolor: INK, color: "#fff", borderColor: YELLOW },
            }}
          >
            {["Today", "Yesterday"][index] ?? dateLabel(date)}
          </ToggleButton>
        );
      })}
    </Box>
  );
}
