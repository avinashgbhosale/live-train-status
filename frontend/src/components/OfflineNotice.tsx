import Alert from "@mui/material/Alert";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { ApiError } from "../api";
import { useOnline } from "../hooks";

const RETRY_MS = 15_000;

export function OfflineNotice() {
  const online = useOnline();
  const client = useQueryClient();

  // React Query reconnects on its own only if it saw the connection drop. It misses a page that opened
  // without one, and Wi-Fi that has no internet, so failed connections are also retried here.
  useEffect(() => {
    if (!online) return;
    const retry = () =>
      void client.refetchQueries({
        type: "active",
        predicate: ({ state }) => state.error instanceof ApiError && state.error.status === null,
      });
    retry();
    const timer = setInterval(retry, RETRY_MS);
    return () => clearInterval(timer);
  }, [online, client]);

  if (online) return null;
  return (
    <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
      You are offline. Live status needs a connection.
    </Alert>
  );
}
