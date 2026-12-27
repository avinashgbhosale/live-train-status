import type { Station } from "./api";

export type Place = [code: string, name: string, lat: number, lng: number];

export interface NearbyStation extends Station {
  km: number;
}

const SHOWN = 6;
const EARTH_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

function distance(lat: number, lng: number, toLat: number, toLng: number) {
  const across = Math.sin(radians(toLng - lng) / 2) ** 2 * Math.cos(radians(lat)) * Math.cos(radians(toLat));
  return 2 * EARTH_KM * Math.asin(Math.sqrt(Math.sin(radians(toLat - lat) / 2) ** 2 + across));
}

export const nearest = (places: Place[], lat: number, lng: number): NearbyStation[] =>
  places
    .map(([code, name, toLat, toLng]) => ({ code, name, km: distance(lat, lng, toLat, toLng) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, SHOWN);

export const distanceLabel = (km: number) => (km < 1 ? "under 1 km" : `${Math.round(km)} km`);

const locate = () =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 15_000, maximumAge: 60_000 }),
  );

/** The list of stations is searched here in the browser, so the location is not sent anywhere. */
export async function findNearby(): Promise<NearbyStation[]> {
  if (!("geolocation" in navigator)) throw new Error("This browser cannot give your location.");
  const position = await locate().catch((error: GeolocationPositionError) => {
    throw new Error(
      error.code === error.PERMISSION_DENIED
        ? "Location is blocked. Allow it for this site in your browser, then try again."
        : "Your location could not be found. Try again, or type the station's name.",
    );
  });
  const list = await import("./stations.json").catch(() => {
    throw new Error("The list of stations could not be loaded. Check your connection and try again.");
  });
  return nearest(list.default as Place[], position.coords.latitude, position.coords.longitude);
}
