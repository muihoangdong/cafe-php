export type Point = [latitude: number, longitude: number];
export type Mode = "car" | "bike" | "foot";
export type RoutePreview = { path: Point[]; meters: number; seconds: number };

export const DEFAULT_MAP_CENTER: Point = [10.7769, 106.7009];

export function parsePoint(value: string): Point | null {
  const coordinates = value
    .trim()
    .match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
  if (!coordinates) return null;
  const lat = Number(coordinates[1]),
    lng = Number(coordinates[2]);
  return Math.abs(lat) <= 85 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

export function googleDirections(
  destination: string,
  origin: string,
  mode: Mode,
) {
  const travelmode = {
    car: "driving",
    bike: "bicycling",
    foot: "walking",
  }[mode];
  const query = new URLSearchParams({ api: "1", destination, travelmode });
  if (origin.trim()) query.set("origin", origin.trim());
  return "https://www.google.com/maps/dir/?" + query.toString();
}

let lastRequestAt = 0;
export async function loadRoute(
  from: Point,
  to: Point,
  mode: Mode,
  signal: AbortSignal,
): Promise<RoutePreview> {
  if (Date.now() - lastRequestAt < 1100)
    throw new Error("Vui lòng đợi một giây rồi thử lại.");
  lastRequestAt = Date.now();
  const base = {
    car:
      import.meta.env.VITE_ROUTING_CAR_URL ||
      "https://routing.openstreetmap.de/routed-car",
    bike:
      import.meta.env.VITE_ROUTING_BIKE_URL ||
      "https://routing.openstreetmap.de/routed-bike",
    foot:
      import.meta.env.VITE_ROUTING_FOOT_URL ||
      "https://routing.openstreetmap.de/routed-foot",
  }[mode].replace(/\/$/, "");
  const encode = ([lat, lng]: Point) => lng.toFixed(5) + "," + lat.toFixed(5);
  const response = await fetch(
    base +
      "/route/v1/driving/" +
      encode(from) +
      ";" +
      encode(to) +
      "?overview=full&geometries=geojson&generate_hints=false",
    {
      signal,
      credentials: "omit",
      referrerPolicy: "strict-origin-when-cross-origin",
    },
  );
  if (!response.ok)
    throw new Error("Dịch vụ chỉ đường đang bận. Bạn có thể mở Google Maps.");
  const data = await response.json();
  const best = data.routes?.[0];
  if (
    data.code !== "Ok" ||
    !Array.isArray(best?.geometry?.coordinates) ||
    best.geometry.coordinates.length < 2 ||
    !Number.isFinite(best.distance) ||
    !Number.isFinite(best.duration)
  ) {
    throw new Error(
      "Không tìm được tuyến phù hợp. Hãy thử điểm khác hoặc mở Google Maps.",
    );
  }
  const path: Point[] = best.geometry.coordinates.map(
    ([lng, lat]: [number, number]) => [lat, lng],
  );
  return { path, meters: best.distance, seconds: best.duration };
}
