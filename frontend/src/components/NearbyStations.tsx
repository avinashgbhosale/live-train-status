import MyLocationIcon from "@mui/icons-material/MyLocation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useState } from "react";

import { distanceLabel, findNearby, type NearbyStation } from "../nearby";
import { BusyButton } from "./BusyButton";
import { RecentLinks } from "./RecentLinks";

export function NearbyStations() {
  const [stations, setStations] = useState<NearbyStation[]>([]);
  const [problem, setProblem] = useState("");
  const [looking, setLooking] = useState(false);

  async function look() {
    setLooking(true);
    setProblem("");
    try {
      setStations(await findNearby());
    } catch (error) {
      setStations([]);
      setProblem((error as Error).message);
    }
    setLooking(false);
  }

  return (
    <Box sx={{ mt: 1.5 }}>
      <BusyButton variant="outlined" color="inherit" startIcon={<MyLocationIcon />} busy={looking} onClick={look}>
        Stations near me
      </BusyButton>
      <Box role="status">
        {problem && (
          <Alert severity="warning" variant="outlined" sx={{ mt: 1.5 }}>
            {problem}
          </Alert>
        )}
        <RecentLinks
          title="Nearest stations, in a straight line"
          links={stations.map(({ code, name, km }) => ({
            to: `/station/${code}`,
            label: `${name} (${code}), ${distanceLabel(km)}`,
          }))}
        />
      </Box>
      {!stations.length && !problem && (
        <Typography variant="body2" color="textSecondary" sx={{ mt: 0.75 }}>
          Your location stays on this device.
        </Typography>
      )}
    </Box>
  );
}
