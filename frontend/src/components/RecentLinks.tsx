import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { useId } from "react";
import { Link } from "react-router";

interface Props {
  title: string;
  links: { to: string; label: string }[];
}

export function RecentLinks({ title, links }: Props) {
  const id = useId();
  if (!links.length) return null;
  return (
    <Box sx={{ mt: 1.5 }}>
      <Typography id={id} variant="body2" color="textSecondary" sx={{ mb: 0.75 }}>
        {title}
      </Typography>
      <Box component="ul" aria-labelledby={id} sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", gap: 1 }}>
        {links.map(({ to, label }) => (
          <li key={to}>
            <Chip
              component={Link}
              to={to}
              label={label}
              clickable
              variant="outlined"
              sx={{ height: "auto", minHeight: 40, borderRadius: 5, "& .MuiChip-label": { py: 0.5, whiteSpace: "normal" } }}
            />
          </li>
        ))}
      </Box>
    </Box>
  );
}
