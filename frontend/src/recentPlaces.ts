import type { Station } from "./api";
import { storedList } from "./storedList";

const MAX_RECENT = 4;

export interface Route {
  from: Station;
  to: Station;
}

const isStation = (station?: Partial<Station> | null) =>
  typeof station?.code === "string" && typeof station.name === "string";

const stations = storedList<Station>("recent-stations", isStation);
const routes = storedList<Route>("recent-routes", (route) => isStation(route?.from) && isStation(route?.to));

export const useRecentStations = stations.use;
export const useRecentRoutes = routes.use;

export function rememberStation(station: Station) {
  const others = stations.read().filter(({ code }) => code !== station.code);
  stations.write([station, ...others].slice(0, MAX_RECENT));
}

export function rememberRoute({ from, to }: Route) {
  const others = routes.read().filter((route) => route.from.code !== from.code || route.to.code !== to.code);
  routes.write([{ from, to }, ...others].slice(0, MAX_RECENT));
}
