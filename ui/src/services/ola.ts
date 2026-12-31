//? Ola Maps Places APIs — static-key auth (same key as the map tiles)
const OLA_BASE = "https://api.olamaps.io";
const API_KEY = process.env.EXPO_PUBLIC_OLA_MAPS_KEY ?? "";

export type DistanceMatrixElement = {
  distance: number | { value?: number } | null;
  duration: number | { value?: number } | null;
};

export type PlaceSuggestion = {
  placeId: string;
  description: string;
  mainText: string; //? short display name, e.g. "Prime Square, Kandivali"
  lat?: number;
  lng?: number;
};

//? Type a place name -> live suggestions (Autocomplete API)
export async function autocompletePlaces(
  input: string,
): Promise<PlaceSuggestion[]> {
  const query = input.trim();
  if (!API_KEY || query.length < 3) return [];
  const res = await fetch(
    `${OLA_BASE}/places/v1/autocomplete?input=${encodeURIComponent(query)}&api_key=${API_KEY}`,
  );
  if (!res.ok) return [];
  const data = await res.json();
  if (data.status !== "ok") return [];
  return (data.predictions ?? []).map(
    (p: {
      place_id?: string;
      description?: string;
      structured_formatting?: { main_text?: string };
      geometry?: { location?: { lat?: number; lng?: number } };
    }) => ({
      placeId: p.place_id ?? "",
      description: p.description ?? "",
      mainText:
        p.structured_formatting?.main_text ??
        (p.description ?? "").split(",")[0],
      lat: p.geometry?.location?.lat,
      lng: p.geometry?.location?.lng,
    }),
  );
}

//? GPS coordinates -> a short human-readable place name (Reverse Geocode API)
export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<string | null> {
  if (!API_KEY) return null;
  //? The API expects a single "latlng" param, not separate lat/lng
  const res = await fetch(
    `${OLA_BASE}/places/v1/reverse-geocode?latlng=${lat},${lng}&api_key=${API_KEY}`,
  );
  if (!res.ok) return null;
  const data = await res.json();
  const first = data.results?.[0];
  if (!first) return null;
  //? Build "Area, City" from address components instead of the full address
  const components: Array<{ types?: string[]; long_name?: string }> =
    first.address_components ?? [];
  const pick = (type: string) =>
    components.find((c) => c.types?.includes(type))?.long_name;
  const area =
    pick("sublocality") ??
    pick("neighbourhood") ??
    first.formatted_address?.split(",")[0];
  const city = pick("locality") ?? pick("administrative_area_level_1");
  if (area && city && area !== city) return `${area}, ${city}`;
  return area ?? first.formatted_address ?? null;
}

//? Address text -> coordinates (Autocomplete API's first geo-tagged hit)
export async function geocodeAddress(
  address: string,
): Promise<{ lat: number; lng: number } | null> {
  const suggestions = await autocompletePlaces(address);
  const first = suggestions.find(
    (s) => typeof s.lat === "number" && typeof s.lng === "number",
  );
  return first ? { lat: first.lat as number, lng: first.lng as number } : null;
}

//? Address text -> coordinates (Geocoding API — reliable for typed names)
export async function geocodeText(
  address: string,
): Promise<{ lat: number; lng: number } | null> {
  const query = address.trim();
  if (!API_KEY || !query) return null;
  const res = await fetch(
    `${OLA_BASE}/places/v1/geocode?address=${encodeURIComponent(query)}&api_key=${API_KEY}`,
  );
  if (!res.ok) return null;
  const data = await res.json();
  const first = data.geocodingResults?.[0];
  const loc = first?.geometry?.location;
  return loc && typeof loc.lat === "number" && typeof loc.lng === "number"
    ? { lat: loc.lat, lng: loc.lng }
    : null;
}

//? Autocomplete place id -> coordinates (Place Details API)
export async function placeDetailsCoords(
  placeId: string,
): Promise<{ lat: number; lng: number } | null> {
  if (!API_KEY || !placeId) return null;
  const res = await fetch(
    `${OLA_BASE}/places/v1/details?place_id=${encodeURIComponent(placeId)}&api_key=${API_KEY}`,
  );
  if (!res.ok) return null;
  const data = await res.json();
  const loc =
    data.result?.geometry?.location ?? data.results?.[0]?.geometry?.location;
  return loc && typeof loc.lat === "number" && typeof loc.lng === "number"
    ? { lat: loc.lat, lng: loc.lng }
    : null;
}

//? Real road route between two points (Directions API)
//? -> encoded polyline + distance/duration for display
export async function getRoute(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
): Promise<{
  polyline: string;
  distanceMeters: number | null;
  durationSeconds: number | null;
} | null> {
  if (!API_KEY) return null;
  const res = await fetch(
    `${OLA_BASE}/routing/v1/directions?origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&overview=full&api_key=${API_KEY}`,
    { method: "POST" },
  );
  if (!res.ok) return null;
  const data = await res.json();
  const route = data.routes?.[0];
  if (!route?.overview_polyline) return null;
  const leg = route.legs?.[0];
  return {
    polyline: route.overview_polyline,
    distanceMeters: typeof leg?.distance === "number" ? leg.distance : null,
    durationSeconds: typeof leg?.duration === "number" ? leg.duration : null,
  };
}

//? Travel time + distance from many origins to one destination
//? (Distance Matrix API — powers per-member ETAs on the Live Map)
export async function getDistanceMatrix(
  origins: string, //? "lat,lng|lat,lng|..."
  destination: string, //? "lat,lng"
): Promise<{ rows: Array<{ elements: DistanceMatrixElement[] }> } | null> {
  if (!API_KEY || !origins || !destination) return null;
  const res = await fetch(
    `${OLA_BASE}/routing/v1/distanceMatrix?origins=${encodeURIComponent(origins)}&destinations=${encodeURIComponent(destination)}&mode=driving&api_key=${API_KEY}`,
  );
  if (!res.ok) return null;
  const data = await res.json();
  return Array.isArray(data.rows) ? data : null;
}
