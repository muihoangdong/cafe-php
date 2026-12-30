import { useCatalogCategories, variantsForCategory } from "./lib/shop";
import { orderMenuProducts } from "./lib/menuOrder";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarDays, Pause, Play } from "lucide-react";
import { ProductCard } from "./components";
import { useContent, type Content } from "./Member";
import type { Product } from "./types";

export function CafeBanner({
  content,
  products,
  peach,
  matcha,
}: {
  content?: Content;
  products: Product[];
  peach?: Product;
  matcha?: Product;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const selected = products.find((p) => p.id === content?.product_id);
  const productPath = (p?: Product) => (p ? `/products/${p.id}` : "/menu");
  const slides = [
    {
      label: "Hương vị ZenTea",
      title: content?.title || (peach ? peach.name : "Trà tươi mỗi ngày"),
      description:
        content?.caption ||
        "Trà pha mới, hương vị dịu nhẹ cho một khoảng nghỉ riêng.",
      image: content?.image || "/tea/banner-tra-dao.jpg",
      to: productPath(selected || (content?.title ? undefined : peach)),
      action: "Khám phá hương vị",
      theme: "peach",
    },
    {
      label: "Góc matcha",
      title: matcha?.name || "Chọn món theo gu",
      description: "Chọn size, đường, đá và topping cho ly nước của bạn.",
      image: "/tea/banner-matcha-latte.jpg",
      to: productPath(matcha),
      action: "Xem món",
      theme: "matcha",
    },
    {
      label: "Thành viên ZenTea",
      title: "Mỗi ly, thêm điểm",
      description: "Tích điểm từ đơn hoàn thành và dùng điểm khi đặt món.",
      image: "/tea/banner-thanh-vien.jpg",
      to: "/membership",
      action: "Xem thẻ thành viên",
      theme: "member",
    },
  ];
  const slide = slides[index];
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(preference.matches);
    preference.addEventListener("change", change);
    return () => preference.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (reduced || paused || hovered || focusWithin) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % 3), 7000);
    return () => window.clearInterval(timer);
  }, [reduced, paused, hovered, focusWithin, index]);
  function move(delta: number) {
    setPaused(true);
    setIndex((i) => (i + delta + slides.length) % slides.length);
  }
  return (
    <section
      className="cafe-banner"
      aria-label="Điểm nổi bật ZenTea"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocusWithin(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocusWithin(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          move(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div
        key={slide.theme}
        className={"cafe-slide cafe-" + slide.theme}
        aria-live={paused ? "polite" : "off"}
      >
        <img
          src={slide.image}
          alt=""
          fetchPriority={index === 0 ? "high" : "auto"}
        />
        <div className="cafe-slide-copy">
          <span className="eyebrow">{slide.label}</span>
          <h1>{slide.title}</h1>
          <p>{slide.description}</p>
          <Link className="btn" to={slide.to}>
            {slide.action} <ArrowRight size={18} />
          </Link>
        </div>
      </div>
      <div className="cafe-controls">
        <button
          type="button"
          aria-label="Banner trước"
          onClick={() => move(-1)}
        >
          <ArrowLeft size={18} />
        </button>
        {slides.map((s, i) => (
          <button
            type="button"
            className="cafe-dot"
            aria-label={s.label}
            aria-pressed={i === index}
            key={s.theme}
            onClick={() => {
              setIndex(i);
              setPaused(true);
            }}
          />
        ))}
        <button type="button" aria-label="Banner sau" onClick={() => move(1)}>
          <ArrowRight size={18} />
        </button>
        {!reduced && (
          <button
            type="button"
            aria-label={paused ? "Bật luân phiên banner" : "Tạm dừng banner"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        )}
      </div>
    </section>
  );
}

export function HomeMenu({ products }: { products: Product[] }) {
  const [category, setCategory] = useState(0);
  const categories = useCatalogCategories().data || [];
  const groups = categories
    .filter((c) => products.some((p) => variantsForCategory(p, c.id).length))
    .map((c) => [c.id, c.name] as const);
  const active = groups.some(([id]) => id === category) ? category : 0;
  const items = orderMenuProducts(
    products.filter((p) => variantsForCategory(p, active).length),
    categories,
  );
  const [limit, setLimit] = useState(8);
  if (!products.length) return null;
  return (
    <section className="collection cafe-menu" id="quick-menu">
      <div className="section-title">
        <h2>Thực đơn ZenTea</h2>
        <Link to="/menu">
          Xem thực đơn <ArrowRight size={18} />
        </Link>
      </div>
      <div
        className="cafe-filters"
        role="group"
        aria-label="Lọc thực đơn theo danh mục"
      >
        {[[0, "Tất cả"] as const, ...groups].map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={active === id}
            onClick={() => {
              setCategory(id);
              setLimit(8);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="product-grid cafe-results" key={active}>
        {items.slice(0, limit).map((p) => (
          <ProductCard key={p.id} product={p} category={active} labeledQuick />
        ))}
      </div>
      {items.length > limit && (
        <button className="btn light" onClick={() => setLimit((n) => n + 8)}>
          Xem thêm món
        </button>
      )}
    </section>
  );
}

export function CafeEvents({ page = false }: { page?: boolean }) {
  const Title = page ? "h1" : "h2";
  const { data: content } = useContent();
  return (
    <section
      className={
        page ? "section cafe-events" : "section cafe-events cafe-events-home"
      }
    >
      <img
        src="/tea/hen-nhau-o-quan.jpg"
        alt="Trà Đào, Trà Xanh Latte và Cà Phê Sữa ZenTea trên bàn ngoài vườn"
        loading="lazy"
      />
      <div>
        <span className="eyebrow">Hoạt động tại ZenTea</span>
        <Title>Hẹn nhau ở quán</Title>
        <p>
          {content?.events_intro ||
            "Gửi yêu cầu cho một buổi gặp nhóm, workshop hoặc dịp đặc biệt. Quán sẽ trao đổi về thời gian và khả năng phục vụ."}
        </p>
        <Link className="btn" to={page ? "/events/register" : "/events"}>
          <CalendarDays size={18} />
          {page ? "Gửi yêu cầu sự kiện" : "Xem hoạt động"}
        </Link>
        {page && (
          <p>
            <Link to="/events/requests">Theo dõi yêu cầu</Link> ·{" "}
            <Link to="/news">Tin tức</Link> ·{" "}
            <Link to="/careers">Tuyển dụng</Link>
          </p>
        )}
      </div>
    </section>
  );
}
