import { useQuery } from "@tanstack/react-query";

import { getTrainStatus, type TrainStatus } from "./api";

const REFRESH_MS = 60_000;

const canChange = (status?: TrainStatus) => status?.state === "running" || status?.state === "not_started";

export const useTrainStatus = (number: string, date: string | null = null) =>
  useQuery({
    queryKey: ["status", number, date],
    queryFn: ({ signal }) => getTrainStatus(number, date, signal),
    staleTime: REFRESH_MS,
    refetchInterval: ({ state }) => canChange(state.data) && REFRESH_MS,
    refetchOnWindowFocus: ({ state }) => canChange(state.data),
  });
