import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { Route, Routes, useLocation, useParams, useSearchParams } from "react-router";

import { AlertBar } from "./components/AlertBar";
import { OfflineNotice } from "./components/OfflineNotice";
import { TopBar } from "./components/TopBar";
import { BetweenPage } from "./pages/BetweenPage";
import { DistrictPage } from "./pages/DistrictPage";
import { HomePage } from "./pages/HomePage";
import { StationPage } from "./pages/StationPage";
import { TrainPage } from "./pages/TrainPage";

function TrainRoute() {
  const { number = "" } = useParams();
  const [params] = useSearchParams();
  const date = params.get("date");
  // Kept here because the page starts afresh when another run of the same train is chosen.
  const [delays, setDelays] = useState<{ number: string; code: string } | null>(null);
  return (
    <TrainPage
      key={`${number} ${date}`}
      number={number}
      date={date}
      from={params.get("from")}
      to={params.get("to")}
      delaysAt={delays?.number === number ? delays.code : null}
      onDelaysAt={(code) => setDelays({ number, code })}
    />
  );
}

function BetweenRoute() {
  const { from = "", to = "" } = useParams();
  const [params] = useSearchParams();
  const date = params.get("date");
  return <BetweenPage key={`${from} ${to} ${date}`} from={from} to={to} date={date} />;
}

function StationRoute() {
  const { code = "" } = useParams();
  return <StationPage key={code} code={code} />;
}

function DistrictRoute() {
  const { id } = useParams();
  return <DistrictPage key={id} id={id} />;
}

export function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <TopBar />
      <Container component="main" sx={{ py: 2.5, flexGrow: 1 }}>
        <OfflineNotice />
        <AlertBar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/train/:number" element={<TrainRoute />} />
          <Route path="/between/:from/:to" element={<BetweenRoute />} />
          <Route path="/station/:code" element={<StationRoute />} />
          <Route path="/district/:id?" element={<DistrictRoute />} />
          <Route path="*" element={<HomePage notice="That page does not exist. Search for a train instead." />} />
        </Routes>
      </Container>
      <Container component="footer" sx={{ pb: 4 }}>
        <Typography variant="body2" color="textSecondary">
          Times are IST. Running data comes from RailYatri and can be late or wrong. Before you travel, check with the
          station or call 139. Not affiliated with Indian Railways.
        </Typography>
      </Container>
    </Box>
  );
}
