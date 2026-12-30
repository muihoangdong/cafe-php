import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Crosshair, MapPin } from "lucide-react";
import {
  branches,
  distanceKm,
  findBranches,
  type Branch,
} from "./lib/branches";
import { googleDirections, type Point } from "./lib/visit";

const VisitMap = lazy(() => import("./VisitMap"));

export function BranchLocator() {
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [origin, setOrigin] = useState<Point | null>(null);
  const [selected, setSelected] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");
  const results = useMemo(
    () => findBranches(search, area, origin),
    [search, area, origin],
  );
  const selectedBranch = results.find((branch) => branch.id === selected);
  const cards = useRef<Record<string, HTMLLIElement | null>>({});
  const list = useRef<HTMLUListElement>(null);
  const locationAttempt = useRef(0);
  useEffect(
    () => () => {
      locationAttempt.current++;
    },
    [],
  );

  function locate() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setMessage("Vị trí hiện tại cần trình duyệt hỗ trợ và kết nối HTTPS.");
      return;
    }
    const attempt = ++locationAttempt.current;
    setLocating(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (attempt !== locationAttempt.current) return;
        const current: Point = [coords.latitude, coords.longitude];
        setOrigin(current);
        setSelected(undefined);
        setLocating(false);
        setMessage("Đã sắp xếp theo khoảng cách đường thẳng.");
      },
      () => {
        if (attempt !== locationAttempt.current) return;
        setLocating(false);
        setMessage(
          "Không lấy được vị trí. Bạn vẫn có thể tìm theo địa chỉ hoặc chọn một cơ sở.",
        );
      },
      { timeout: 10000, maximumAge: 30000 },
    );
  }

  function select(branch: Branch, fromMap = false) {
    setSelected(branch.id);
    if (fromMap) {
      const card = cards.current[branch.id];
      if (list.current && card)
        list.current.scrollTop +=
          card.getBoundingClientRect().top -
          list.current.getBoundingClientRect().top;
    }
  }

  return (
    <section className="section visit-page branch-locator">
      <h1>Hệ thống cửa hàng ZenTea</h1>
      <div className="branch-toolbar">
        <input
          type="search"
          aria-label="Tìm theo tên hoặc địa chỉ"
          placeholder="Tìm theo tên hoặc địa chỉ…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setSelected(undefined);
          }}
        />
        <select
          aria-label="Lọc khu vực"
          value={area}
          onChange={(e) => {
            setArea(e.target.value);
            setSelected(undefined);
          }}
        >
          <option value="">Tất cả tỉnh/thành</option>
          {[...new Set(branches.map((branch) => branch.city))].map((city) => (
            <option key={city}>{city}</option>
          ))}
          <optgroup label="Phường">
            {branches.map((branch) => (
              <option key={branch.id}>{branch.district}</option>
            ))}
          </optgroup>
        </select>
        <button className="branch-near" disabled={locating} onClick={locate}>
          <Crosshair size={18} />{" "}
          {locating ? "Đang tìm vị trí…" : "Gần tôi nhất"}
        </button>
      </div>
      {message && (
        <p className="branch-status" role="status">
          {message}
        </p>
      )}
      <div className="branch-layout">
        <div className="branch-directory">
          <div className="branch-count">
            <span aria-live="polite">Tìm thấy {results.length} cửa hàng</span>
            {origin && (
              <button
                type="button"
                onClick={() => {
                  setOrigin(null);
                  setSelected(undefined);
                  setMessage("");
                }}
              >
                Bỏ sắp xếp gần tôi
              </button>
            )}
          </div>
          <ul className="branch-list" ref={list}>
            {results.map((branch) => (
              <li
                className={
                  "branch-card" +
                  (selectedBranch?.id === branch.id ? " selected" : "")
                }
                key={branch.id}
                ref={(el) => {
                  cards.current[branch.id] = el;
                }}
              >
                <img src={branch.image} alt="" width="86" height="86" />
                <div>
                  <h2>
                    <button
                      type="button"
                      aria-pressed={selectedBranch?.id === branch.id}
                      onClick={() => select(branch)}
                    >
                      {branch.name}
                    </button>
                  </h2>
                  <p>{branch.address}</p>
                  {origin && (
                    <small>
                      <MapPin size={14} />{" "}
                      {new Intl.NumberFormat("vi-VN", {
                        maximumFractionDigits: 1,
                      }).format(distanceKm(origin, branch.point))}{" "}
                      km
                    </small>
                  )}
                  <div className="branch-links">
                    <a
                      href={googleDirections(
                        branch.address,
                        origin?.join(",") || "",
                        "car",
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Xem tuyến ô tô
                    </a>
                    <Link to={"/visit/" + branch.id}>Xem chi tiết</Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {!results.length && (
            <p className="branch-empty">Không tìm thấy cơ sở phù hợp.</p>
          )}
        </div>
        <Suspense
          fallback={
            <div className="visit-map-shell visit-map-placeholder">
              Đang tải bản đồ…
            </div>
          }
        >
          <VisitMap
            branches={results}
            activeId={selectedBranch?.id}
            onBranch={(branch) => select(branch, true)}
            origin={origin}
            destination={null}
            route={null}
          />
        </Suspense>
      </div>
    </section>
  );
}
