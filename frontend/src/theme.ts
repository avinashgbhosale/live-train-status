import { createTheme } from "@mui/material/styles";

export const INK = "#16181d";
export const YELLOW = "#ffcb05";

const heading = { fontFamily: '"Barlow Condensed", "Arial Narrow", sans-serif', fontWeight: 700, lineHeight: 1.1 };

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "data-color-scheme" },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: "#1f5fbf" },
        error: { main: "#b3261e" },
        success: { main: "#17703a" },
        background: { default: "#f4f4f1", paper: "#ffffff" },
        text: { primary: INK, secondary: "#5d626d" },
        divider: "#dcdcd6",
      },
    },
    dark: {
      palette: {
        primary: { main: "#7fb0ff" },
        error: { main: "#ff8a80" },
        success: { main: "#6fd195" },
        background: { default: "#121317", paper: "#1c1e24" },
        text: { primary: "#ecedf0", secondary: "#a0a5b1" },
        divider: "#33363f",
      },
    },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: "Barlow, system-ui, sans-serif",
    h1: { ...heading, fontSize: "2.25rem" },
    h2: { ...heading, fontSize: "1.375rem" },
    button: { textTransform: "none", fontWeight: 600, fontSize: "1rem" },
  },
  components: {
    MuiCssBaseline: { styleOverrides: { body: { fontVariantNumeric: "tabular-nums" } } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
    // Inside the control, in its text colour, so that it shows on any background.
    MuiButtonBase: {
      styleOverrides: { root: { "&.Mui-focusVisible": { outline: "2px solid currentColor", outlineOffset: -4 } } },
    },
    MuiButton: { defaultProps: { disableElevation: true } },
  },
});
