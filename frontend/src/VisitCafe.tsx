import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowUpRight,
  Clock3,
  Crosshair,
  MapPin,
  Navigation,
  Phone,
  Route,
} from "lucide-react";
import { branches } from "./lib/branches";
import { useContent } from "./Member";
import { useSales } from "./lib/sales";
import {
  googleDirections,
  loadRoute,
  parsePoint,
  type Mode,
  type Point,
  type RoutePreview,
} from "./lib/visit";

const VisitMap = lazy(() => import("./VisitMap"));
const modes: [Mode, string][] = [
  ["car", "Ô tô"],
  ["bike", "Xe đạp"],
  ["foot", "Đi bộ"],
];

export function VisitCafe() {
  const contentQuery = useContent();
  const content = contentQuery.data;
  const { data: sales } = useSales();
  const { branchId } = useParams();
  const branch = branches.find((item) => item.id === branchId);
  const address = branch?.address || content?.address?.trim();
  const phone = content?.phone?.trim();
  const destination = useMemo(() => {
    if (branch) return branch.point;
    if (content?.latitude == null || content.longitude == null) return null;
    return parsePoint(content.latitude + "," + content.longitude);
  }, [branch, content?.latitude, content?.longitude]);
  const destinationLabel = address || destination?.join(",");
  const settings = sales?.settings;
  const hours =
    content?.hours ||
    (settings && settings.opens !== settings.closes
      ? settings.opens + " – " + settings.closes
      : null);
  const [originText, setOrigin] = useState("");
  const origin = useMemo(() => parsePoint(originText), [originText]);
  const [mode, setMode] = useState<Mode>("car");
  const [route, setRoute] = useState<RoutePreview | null>(null);
  const [status, setStatus] = useState("");
  const [routing, setRouting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState(false);
  const request = useRef<AbortController>();
  const locationAttempt = useRef(0);

  useEffect(
    () => () => {
      request.current?.abort();
      locationAttempt.current++;
    },
    [],
  );
  useEffect(() => {
    clearPreview();
  }, [destination]);
  function clearPreview() {
    request.current?.abort();
    request.current = undefined;
    setRoute(null);
    setStatus("");
    setRouting(false);
  }
  function changeOrigin(value: string) {
    locationAttempt.current++;
    setLocating(false);
    setOrigin(value);
    clearPreview();
  }
  function pick(point: Point) {
    if (!picking) return;
    changeOrigin(point.map((n) => n.toFixed(5)).join(", "));
    setPicking(false);
  }
  function locate() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setStatus(
        "Vị trí hiện tại cần trình duyệt hỗ trợ và kết nối HTTPS. Bạn có thể chọn điểm trên bản đồ.",
      );
      return;
    }
    const attempt = ++locationAttempt.current;
    setLocating(true);
    clearPreview();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (attempt !== locationAttempt.current) return;
        setPicking(false);
        changeOrigin(
          coords.latitude.toFixed(5) + ", " + coords.longitude.toFixed(5),
        );
      },
      () => {
        if (attempt !== locationAttempt.current) return;
        setLocating(false);
        setStatus(
          "Không lấy được vị trí. Hãy cho phép truy cập vị trí hoặc chọn điểm trên bản đồ.",
        );
      },
      { timeout: 10000, maximumAge: 30000 },
    );
  }
  async function preview() {
    if (!origin || !destination || routing) return;
    clearPreview();
    const controller = new AbortController();
    request.current = controller;
    setRouting(true);
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const result = await loadRoute(
        origin,
        destination,
        mode,
        controller.signal,
      );
      if (request.current === controller) setRoute(result);
    } catch (error) {
      if (request.current === controller) {
        setStatus(
          controller.signal.aborted
            ? "Dịch vụ phản hồi quá lâu. Bạn có thể mở Google Maps."
            : error instanceof Error && error.name !== "TypeError"
              ? error.message
              : "Không tải được tuyến. Bạn có thể mở Google Maps.",
        );
      }
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) setRouting(false);
    }
  }

  if (branchId && !branch)
    return (
      <section className="section visit-page">
        <h1>Không tìm thấy cơ sở</h1>
        <Link to="/visit">Xem tất cả cơ sở</Link>
      </section>
    );
  return (
    <section className="section visit-page">
      <Link className="eyebrow" to="/visit">
        ← Tất cả cơ sở
      </Link>
      <h1>Tìm đường đến ZenTea</h1>
      <div className="visit-layout">
        <div className="visit-panel">
          <div className="visit-destination">
            <MapPin size={23} aria-hidden="true" />
            <div>
              <strong>{branch?.name || "ZenTea"}</strong>
              <p>
                {address ||
                  (destination
                    ? destination.join(", ")
                    : contentQuery.isPending
                      ? "Đang tải địa chỉ…"
                      : "Cửa hàng đang cập nhật địa chỉ.")}
              </p>
              {hours && (
                <small>
                  <Clock3 size={14} /> {hours}
                </small>
              )}
            </div>
          </div>
          <label htmlFor="visit-origin">Điểm xuất phát</label>
          <input
            id="visit-origin"
            value={originText}
            maxLength={200}
            placeholder="Nhập địa chỉ hoặc vĩ độ, kinh độ"
            onChange={(e) => changeOrigin(e.target.value)}
          />
          <div className="visit-origin-actions">
            <button
              type="button"
              aria-pressed={picking}
              onClick={() => setPicking(!picking)}
            >
              <MapPin size={15} />{" "}
              {picking ? "Bấm vào bản đồ" : "Chọn trên bản đồ"}
            </button>
            <button type="button" disabled={locating} onClick={locate}>
              <Crosshair size={15} />{" "}
              {locating ? "Đang định vị…" : "Vị trí của tôi"}
            </button>
          </div>
          <span className="visit-label">Phương tiện</span>
          <div className="visit-modes" role="group" aria-label="Phương tiện">
            {modes.map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={mode === key}
                onClick={() => {
                  setMode(key);
                  clearPreview();
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div aria-live="polite" className="visit-route-state">
            {status ? (
              <p className="notice">{status}</p>
            ) : route ? (
              <p className="visit-estimate">
                <Route size={20} />{" "}
                <strong>
                  {new Intl.NumberFormat("vi-VN", {
                    maximumFractionDigits: 1,
                  }).format(route.meters / 1000)}{" "}
                  km
                </strong>{" "}
                · khoảng{" "}
                <strong>
                  {Math.max(1, Math.round(route.seconds / 60))} phút
                </strong>
              </p>
            ) : (
              <p>
                {!destination
                  ? "Cần tọa độ cửa hàng để vẽ tuyến tại đây."
                  : "Chọn điểm trên bản đồ, dùng vị trí hiện tại hoặc nhập tọa độ để xem tuyến."}
              </p>
            )}
          </div>
          <div className="visit-actions">
            <button
              className="btn"
              disabled={!origin || !destination || routing}
              onClick={preview}
            >
              <Navigation size={17} />{" "}
              {routing ? "Đang tìm tuyến…" : "Xem tuyến trên bản đồ"}
            </button>
            {destinationLabel && (
              <a
                className="btn light"
                target="_blank"
                rel="noreferrer"
                href={googleDirections(destinationLabel, originText, mode)}
              >
                Mở Google Maps <ArrowUpRight size={17} />
              </a>
            )}
          </div>
          <small className="visit-privacy">
            Khi xem tuyến trên trang, tọa độ được gửi tới dịch vụ định tuyến.
            Thời gian hiển thị là ước tính.{" "}
            <a
              href="https://routing.openstreetmap.de/about.html"
              target="_blank"
              rel="noreferrer"
            >
              Dữ liệu tuyến
            </a>
          </small>
          <div className="visit-links">
            {phone && (
              <a href={"tel:" + phone.replace(/[^\d+]/g, "")}>
                <Phone size={16} /> {phone}
              </a>
            )}
            <Link to="/menu">Xem thực đơn →</Link>
          </div>
        </div>
        <div className={"visit-map-column" + (picking ? " is-picking" : "")}>
          <Suspense
            fallback={
              <div className="visit-map-shell visit-map-placeholder">
                Đang tải bản đồ…
              </div>
            }
          >
            <VisitMap
              origin={origin}
              destination={destination}
              route={route}
              onPick={pick}
            />
          </Suspense>
          <div className="visit-legend">
            <span>
              <i /> ZenTea
            </span>
            <span>
              <i /> Điểm xuất phát
            </span>
            <a
              href="https://www.openstreetmap.org/fixthemap"
              target="_blank"
              rel="noreferrer"
            >
              Báo lỗi bản đồ
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
