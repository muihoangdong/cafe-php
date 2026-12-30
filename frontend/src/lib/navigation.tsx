import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  useLocation,
  useNavigationType,
  useSearchParams,
} from "react-router-dom";

/** Giữ bộ lọc trong mục lịch sử hiện tại, chỉ thêm một mục khi đổi trang. */
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const n = Number(params.get("page"));
  const page = Number.isSafeInteger(n) && n > 0 ? n : 1;
  function setPage(value: number) {
    const next = new URLSearchParams(params);
    if (value > 1) next.set("page", String(value));
    else next.delete("page");
    setParams(next, { state });
  }
  function filter(name: string, fallback = "", privateValue = false) {
    const raw: unknown = privateValue ? state?.[name] : params.get(name);
    const value = typeof raw === "string" && raw ? raw : fallback;
    function update(input: string) {
      const next = new URLSearchParams(params);
      if (!privateValue && input && input !== fallback) next.set(name, input);
      else next.delete(name);
      next.delete("page");
      setParams(next, {
        replace: true,
        state: privateValue ? { ...state, [name]: input } : state,
      });
    }
    return [value, update] as const;
  }
  return { page, setPage, filter };
}

const STORE = "zentea-scroll";
const positions: Record<string, number> = (() => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) || "{}");
    // Mục lịch sử đầu tiên sau mỗi lần tải trang luôn có khóa "default". Chỉ giữ vị trí của nó khi tải lại
    // hoặc bấm Back/Forward vào trang; mở trang mới (gõ địa chỉ, bấm link thường) thì bắt đầu từ đầu.
    const entry = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    if (entry?.type !== "reload" && entry?.type !== "back_forward")
      delete saved.default;
    return saved;
  } catch {
    return {};
  }
})();

/**
 * Giữ vị trí cuộn theo từng mục lịch sử: bấm Back/Forward (hoặc tải lại trang) thì về đúng chỗ đang xem,
 * mở trang mới thì cuộn lên đầu. Dữ liệu tải bất đồng bộ nên thử lại tới khi trang đủ dài.
 */
export function useScrollMemory() {
  const location = useLocation();
  const type = useNavigationType();

  const lastKey = useRef(location.key);

  useLayoutEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    if (type === "REPLACE") delete positions[lastKey.current];
    lastKey.current = location.key;
    const save = () => {
      positions[location.key] = window.scrollY;
    };
    const persist = () => {
      try {
        sessionStorage.setItem(STORE, JSON.stringify(positions));
      } catch {
        // Trình duyệt có thể chặn lưu trữ. Back/Forward vẫn dùng bộ nhớ trong tab.
      }
    };
    if (type === "REPLACE") save();
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("click", save, true);
    window.addEventListener("pagehide", persist);
    return () => {
      window.removeEventListener("scroll", save);
      window.removeEventListener("click", save, true);
      window.removeEventListener("pagehide", persist);
      persist();
    };
  }, [location.key, type]);

  useLayoutEffect(() => {
    if (type === "REPLACE") return;
    const anchor = location.hash ? location.hash.slice(1) : "";
    // Ưu tiên vị trí đã xem khi quay lại, kể cả khi đường dẫn có #mục.
    const target = type === "POP" ? positions[location.key] : undefined;
    if (target === undefined && !anchor) {
      window.scrollTo(0, 0);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const stop = () => cancelAnimationFrame(frame);
    // Người dùng tự cuộn thì thôi, không kéo trang về vị trí cũ nữa.
    const events = ["wheel", "touchstart", "keydown", "mousedown"];
    events.forEach((e) => window.addEventListener(e, stop, { once: true }));
    const tick = () => {
      let ready: boolean;
      if (target !== undefined) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo(0, Math.min(target, Math.max(0, max)));
        ready = max >= target;
      } else {
        const element = document.getElementById(anchor);
        element?.scrollIntoView();
        ready = !!element;
      }
      if (!ready && performance.now() - started < 2000)
        frame = requestAnimationFrame(tick);
    };
    // Đợi trình duyệt hoàn tất chuyển mục lịch sử trước khi khôi phục vị trí.
    frame = requestAnimationFrame(tick);
    return () => {
      stop();
      events.forEach((e) => window.removeEventListener(e, stop));
    };
  }, [location.key]);
}

/** Hiệu ứng hiện dần khi đổi trang. */
export function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const back = useNavigationType() === "POP";
  return (
    <div
      key={pathname}
      className={back ? "page-transition returning" : "page-transition"}
    >
      {children}
    </div>
  );
}
