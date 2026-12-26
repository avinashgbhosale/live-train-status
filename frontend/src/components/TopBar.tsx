import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import { useColorScheme } from "@mui/material/styles";
import Tooltip from "@mui/material/Tooltip";
import { Link as RouterLink } from "react-router";

import { INK, YELLOW } from "../theme";
import { TrainSearch } from "./TrainSearch";

function ColorModeButton() {
  const { mode, systemMode, setMode } = useColorScheme();
  const dark = (mode === "system" ? systemMode : mode) === "dark";
  const label = dark ? "Use light colours" : "Use dark colours";
  return (
    <Tooltip title={label}>
      <IconButton color="inherit" aria-label={label} onClick={() => setMode(dark ? "light" : "dark")}>
        {dark ? <LightModeIcon /> : <DarkModeIcon />}
      </IconButton>
    </Tooltip>
  );
}

export function TopBar() {
  return (
    <AppBar position="static" elevation={0} sx={{ bgcolor: INK, color: "#fff", backgroundImage: "none" }}>
      <Container
        sx={{ py: 1.5, display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 4, rowGap: 1.5 }}
      >
        <Link
          component={RouterLink}
          to="/"
          variant="h2"
          underline="none"
          sx={{ color: YELLOW, fontSize: "1.5rem", flexGrow: { xs: 1, md: 0 } }}
        >
          Live Train Status
        </Link>
        <Box sx={{ order: { xs: 1, md: 0 }, flex: { xs: "1 1 100%", md: "0 1 560px" } }}>
          <TrainSearch />
        </Box>
        <Box sx={{ ml: { md: "auto" }, mr: -1 }}>
          <ColorModeButton />
        </Box>
      </Container>
    </AppBar>
  );
}
