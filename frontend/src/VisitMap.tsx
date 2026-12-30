import { useEffect, useRef, useState } from "react";
import {
  circleMarker,
  marker,
  divIcon,
  map,
  polyline,
  tileLayer,
  type Map as LeafletMap,
  type LayerGroup,
  layerGroup,
} from "leaflet";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { Branch } from "./lib/branches";

setWorkerUrl(workerUrl);
import { DEFAULT_MAP_CENTER, type Point, type RoutePreview } from "./lib/visit";

export default function VisitMap({
  destination,
  origin,
  route,
  onPick,
  branches,
  activeId,
  onBranch,
}: {
  destination: Point | null;
  origin: Point | null;
  route: RoutePreview | null;
  onPick?: (point: Point) => void;
  branches?: Branch[];
  activeId?: string;
  onBranch?: (branch: Branch) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<LeafletMap>();
  const features = useRef<LayerGroup>();
  const pick = useRef(onPick);
  const chooseBranch = useRef(onBranch);
  useEffect(() => {
    chooseBranch.current = onBranch;
  }, [onBranch]);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);
  useEffect(() => {
    if (!container.current) return;
    const view = map(container.current, {
      scrollWheelZoom: false,
      zoomControl: true,
    }).setView(DEFAULT_MAP_CENTER, 13);
    instance.current = view;
    const raster = import.meta.env.VITE_MAP_TILE_URL;
    const installRaster = () => {
      const base = tileLayer(
        raster || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        },
      );
      let loaded = 0;
      base.on("loading", () => {
        loaded = 0;
      });
      base.on("tileload", () => {
        loaded++;
        setTilesUnavailable(false);
      });
      base.on("load", () => setTilesUnavailable(loaded === 0));
      base.addTo(view);
    };
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    if (raster) installRaster();
    else {
      let vector: ReturnType<typeof maplibreGL> | undefined;
      try {
        vector = maplibreGL({
          style: "https://tiles.openfreemap.org/styles/liberty",
          attributionControl: false,
        });
        vector.addTo(view);
        const credit =
          '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>';
        view.attributionControl?.addAttribution(credit);
        const gl = vector.getMaplibreMap();
        fallbackTimer = setTimeout(() => {
          if (!gl.isStyleLoaded()) {
            vector?.remove();
            view.attributionControl?.removeAttribution(credit);
            installRaster();
          }
        }, 7000);
        gl.once("load", () => clearTimeout(fallbackTimer));
      } catch {
        vector?.remove();
        installRaster();
      }
    }
    features.current = layerGroup().addTo(view);
    view.on("click", (event) =>
      pick.current?.([event.latlng.lat, event.latlng.wrap().lng]),
    );
    return () => {
      clearTimeout(fallbackTimer);
      view.remove();
      instance.current = undefined;
      features.current = undefined;
    };
  }, []);
  function fit(overview = false) {
    const view = instance.current;
    if (!view) return;
    if (branches?.length) {
      const active = branches.find((branch) => branch.id === activeId);
      if (active && !overview)
        view.setView(active.point, 15, { animate: false });
      else
        view.fitBounds(
          [
            ...branches.map((branch) => branch.point),
            ...(origin ? [origin] : []),
          ],
          { padding: [42, 42], maxZoom: 15, animate: false },
        );
      return;
    }
    if (origin && destination)
      view.fitBounds(route?.path || [origin, destination], {
        padding: [34, 34],
        maxZoom: 16,
        animate: false,
      });
    else
      view.setView(
        destination || origin || DEFAULT_MAP_CENTER,
        destination || origin ? 16 : 13,
        { animate: false },
      );
  }
  useEffect(() => {
    if (!features.current) return;
    const group = features.current.clearLayers();
    for (const branch of branches || []) {
      const tip = document.createElement("span");
      tip.textContent = branch.name;
      marker(branch.point, {
        icon: divIcon({
          className:
            "branch-marker" + (activeId === branch.id ? " active" : ""),
          html: "<span></span>",
          iconSize: [34, 42],
          iconAnchor: [17, 42],
        }),
        title: branch.name,
        alt: branch.name,
      })
        .bindTooltip(tip, { direction: "top", offset: [0, -34] })
        .on("click", () => chooseBranch.current?.(branch))
        .addTo(group);
    }
    if (route)
      polyline(route.path, { color: "#1b6d51", weight: 6, opacity: 0.9 }).addTo(
        group,
      );
    if (destination)
      circleMarker(destination, {
        radius: 10,
        fillColor: "#26705a",
        color: "#fff",
        weight: 3,
        fillOpacity: 1,
      })
        .bindTooltip("ZenTea")
        .addTo(group);
    if (origin)
      circleMarker(origin, {
        radius: 8,
        fillColor: "#c7752d",
        color: "#fff",
        weight: 3,
        fillOpacity: 1,
      })
        .bindTooltip("Điểm xuất phát")
        .addTo(group);
    fit();
  }, [destination, origin, route, branches, activeId]);
  return (
    <div className="visit-map-shell">
      <div ref={container} className="visit-map" aria-label="Bản đồ ZenTea" />
      {tilesUnavailable && (
        <p className="visit-tile-error" role="status">
          Không tải được bản đồ nền. Bạn có thể nhập tọa độ hoặc mở Google Maps.
        </p>
      )}
      {(destination || origin || !!branches?.length) && (
        <button type="button" className="visit-fit" onClick={() => fit(true)}>
          {branches ? "Xem tất cả cơ sở" : "Xem toàn tuyến"}
        </button>
      )}
    </div>
  );
}
