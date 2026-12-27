import InstallIcon from "@mui/icons-material/InstallMobile";
import MapIcon from "@mui/icons-material/Map";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Typography from "@mui/material/Typography";
import { Link } from "react-router";

import type { Train } from "../api";
import { SavedTrainStatus } from "../components/SavedTrainStatus";
import { JourneyForm } from "../components/JourneyForm";
import { NearbyStations } from "../components/NearbyStations";
import { RecentLinks } from "../components/RecentLinks";
import { StationForm } from "../components/StationForm";
import { useTitle } from "../hooks";
import { install, useCanInstall } from "../install";
import { useRecentRoutes, useRecentStations } from "../recentPlaces";
import { useTrainList } from "../trainLists";

const POPULAR: Train[] = [
  { number: "12951", name: "Mumbai Central - New Delhi Rajdhani Express" },
  { number: "22436", name: "New Delhi - Varanasi Vande Bharat Express" },
  { number: "12627", name: "Karnataka SF Express" },
  { number: "12301", name: "Howrah - New Delhi Rajdhani Express" },
  { number: "12123", name: "Mumbai CSMT - Pune Deccan Queen" },
  { number: "12621", name: "Tamil Nadu SF Express" },
];

interface GroupProps {
  title: string;
  trains: Train[];
  showsStatus?: (number: string) => boolean;
}

function TrainGroup({ title, trains, showsStatus }: GroupProps) {
  if (!trains.length) return null;
  return (
    <Box component="section" sx={{ mt: 4 }}>
      <Typography variant="h2" gutterBottom>
        {title}
      </Typography>
      <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: "repeat(auto-fill, minmax(min(300px, 100%), 1fr))" }}>
        {trains.map(({ number, name }) => (
          <Card key={number} variant="outlined">
            <CardActionArea
              component={Link}
              to={`/train/${number}`}
              sx={{ height: "100%", px: 2, py: 1.5, display: "flex", alignItems: "flex-start", justifyContent: "flex-start" }}
            >
              <Box component="b" sx={{ width: "4rem", flexShrink: 0 }}>
                {number}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                {name}
                {showsStatus?.(number) && <SavedTrainStatus number={number} />}
              </Box>
            </CardActionArea>
          </Card>
        ))}
      </Box>
    </Box>
  );
}

interface Props {
  notice?: string;
  /** The train whose page failed to load. Asking for it again here would restart that page, without end. */
  failed?: string;
}

export function HomePage({ notice, failed }: Props) {
  useTitle();
  const canInstall = useCanInstall();
  const saved = useTrainList("saved");
  const recent = useTrainList("recent").filter(({ number }) => !saved.some((train) => train.number === number));
  const routes = useRecentRoutes();
  const stations = useRecentStations();
  return (
    <>
      {notice && (
        <Alert severity="error" variant="outlined">
          {notice}
        </Alert>
      )}
      <Typography variant="h1" sx={{ mt: 3, mb: 1 }}>
        Where is my train?
      </Typography>
      <Typography>
        Search by train number or name to see where it is now, how late it is and when it reaches each station.
      </Typography>
      {canInstall && (
        <Button variant="outlined" startIcon={<InstallIcon />} onClick={install} sx={{ mt: 2 }}>
          Install app
        </Button>
      )}
      <Box component="section" sx={{ mt: 4 }}>
        <Typography variant="h2" gutterBottom>
          Trains between stations
        </Typography>
        <JourneyForm />
        <RecentLinks
          title="Recent routes"
          links={routes.map(({ from, to }) => ({ to: `/between/${from.code}/${to.code}`, label: `${from.name} to ${to.name}` }))}
        />
      </Box>
      <Box component="section" sx={{ mt: 4 }}>
        <Typography variant="h2" gutterBottom>
          Station board
        </Typography>
        <StationForm />
        <NearbyStations />
        <RecentLinks
          title="Recent stations"
          links={stations.map(({ code, name }) => ({ to: `/station/${code}`, label: name }))}
        />
      </Box>
      <Box component="section" sx={{ mt: 4 }}>
        <Typography variant="h2" gutterBottom>
          Trains in a district
        </Typography>
        <Typography sx={{ mb: 1.5 }}>See the trains in one district on a live map.</Typography>
        <Button component={Link} to="/district" variant="outlined" color="inherit" startIcon={<MapIcon />}>
          Choose a district
        </Button>
      </Box>
      <TrainGroup title="Saved trains" trains={saved} showsStatus={(number) => number !== failed} />
      <TrainGroup title="Recent trains" trains={recent} />
      <TrainGroup title="Popular trains" trains={POPULAR} />
    </>
  );
}
