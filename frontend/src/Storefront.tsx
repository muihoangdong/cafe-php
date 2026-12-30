import { CafeBanner, HomeMenu } from "./CafeExperience";
import { Specials } from "./CustomerSales";
import { promo, useSales } from "./lib/sales";
import { isAdmin } from "./lib/permissions";
import { NoticeBell, useContent } from "./Member";
import { useEffect, useState, useRef } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Heart,
  ShoppingBasket,
  UserRound,
  Menu,
  X,
  LogOut,
  House,
  Utensils,
  Search,
  ChevronDown,
  Plus,
  TicketPercent,
  ChevronRight,
  Leaf,
  Sparkles,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, money } from "./lib/api";
import {
  photo,
  minimum,
  matchProducts,
  useDiscovery,
  useCatalogCategories,
  variantsForCategory,
  useShelf,
  useShop,
  useOffers,
  discountText,
  saving,
  drinks,
} from "./lib/shop";
import { useCart, useAuth, cartTotal } from "./lib/store";
import { Logo, ProductCard, Empty } from "./components";
import { ProductPage } from "./Catalog";
import { Cart } from "./Orders";
import type { Product } from "./types";

function Categories() {
  const { data = [] } = useDiscovery();
  const categories = useCatalogCategories().data || [];
  const groups = categories.flatMap((category) => {
    const p = data.find(
      (product) => variantsForCategory(product, category.id).length,
    );
    return p ? [{ category, p }] : [];
  });
  return (
    <div className="tea-groups">
      {groups.map(({ category, p }) => (
        <Link key={category.id} to={"/menu?category=" + category.id}>
          <img
            src={
              category.image ||
              variantsForCategory(p, category.id)[0]?.image ||
              photo(p)
            }
            alt=""
          />
          <span>{category.name}</span>
          <ChevronRight size={17} aria-hidden="true" />
        </Link>
      ))}
    </div>
  );
}
function Finder() {
  const [term, set] = useState("");
  const [focus, show] = useState(false);
  const go = useNavigate();
  const { data = [] } = useDiscovery();
  const hits = matchProducts(data, term);
  return (
    <form
      className="finder"
      role="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        show(false);
        go("/menu?search=" + encodeURIComponent(term.trim()));
      }}
    >
      <button aria-label="Tìm kiếm">
        <Search size={21} />
      </button>
      <input
        aria-label="Tìm đồ uống"
        placeholder="Bạn muốn uống gì?"
        value={term}
        onFocus={() => show(true)}
        onChange={(e) => {
          set(e.target.value);
          show(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") show(false);
        }}
      />
      {term && (
        <button type="button" aria-label="Xóa tìm kiếm" onClick={() => set("")}>
          <X size={16} />
        </button>
      )}
      {focus && (
        <div className="results">
          <strong>{term ? "Kết quả tìm kiếm" : "Gợi ý cho bạn"}</strong>
          {hits.slice(0, 5).map((p) => (
            <Link key={p.id} to={"/products/" + p.id}>
              <img src={photo(p)} alt="" />
              {p.name}
              <b>{minimum(p)}</b>
            </Link>
          ))}
          {!hits.length && <p>Chưa tìm thấy món phù hợp.</p>}
          <Link to="/menu">
            Xem thực đơn <ArrowRight size={16} />
          </Link>
        </div>
      )}
    </form>
  );
}
export function ShopBar({ logout }: { logout: () => void }) {
  const [open, set] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const { user } = useAuth();
  const { key } = useLocation();
  const show = useShop((s) => s.show);
  const count = useCart((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  const account = user
    ? isAdmin(user.role)
      ? "/admin"
      : "/profile"
    : "/login";
  useEffect(() => {
    set(false);
    setBrowsing(false);
    show(null);
  }, [key, show]);
  return (
    <>
      <header
        className="shop-bar"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            set(false);
            setBrowsing(false);
          }
        }}
      >
        <div className="bar-inner">
          <Logo />
          <Finder key={key} />
          <nav className={open ? "expanded" : ""} onClick={() => set(false)}>
            <NavLink to="/" end>
              Trang chủ
            </NavLink>
            <div
              className={browsing ? "browse browsing" : "browse"}
              onMouseEnter={() => setBrowsing(true)}
              onMouseLeave={() => setBrowsing(false)}
              onClick={() => setBrowsing(false)}
              onFocus={(e) => {
                if (e.target.matches(":focus-visible")) setBrowsing(true);
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  setBrowsing(false);
              }}
            >
              <NavLink to="/menu">
                Thực đơn <ChevronDown size={16} />
              </NavLink>
              <Categories />
            </div>
            <NavLink to="/offers">Ưu đãi</NavLink>
            <NavLink to="/visit">Tìm đường</NavLink>
            <NavLink to="/events">Hoạt động</NavLink>
            {open && (
              <>
                <NavLink to="/news">Tin tức</NavLink>
                <NavLink to="/careers">Tuyển dụng</NavLink>
              </>
            )}
            {open && <Link to="/#story">Chuyện ZenTea</Link>}
            <Link to="/membership">Thành viên</Link>
            {user && open && <Link to="/orders">Đơn của tôi</Link>}
          </nav>
          <div className="tools">
            {user && <NoticeBell />}
            <Link to="/favorites" aria-label="Yêu thích">
              <Heart />
            </Link>
            <Link to={account} aria-label={user ? "Tài khoản" : "Đăng nhập"}>
              <UserRound />
            </Link>
            {user && (
              <button onClick={logout} aria-label="Đăng xuất">
                <LogOut size={19} />
              </button>
            )}
            <button
              className="cart-link"
              aria-label="Giỏ hàng"
              onClick={() => show("cart")}
            >
              <ShoppingBasket />
              <span>{count}</span>
            </button>
            <button
              className="mobile-toggle"
              onClick={() => set(!open)}
              aria-label="Mở menu"
              aria-expanded={open}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <nav className="dock">
        <NavLink to="/" end>
          <House />
          Trang chủ
        </NavLink>
        <NavLink to="/menu">
          <Utensils />
          Thực đơn
        </NavLink>
        <NavLink to="/favorites">
          <Heart />
          Yêu thích
        </NavLink>
        <button onClick={() => show("cart")}>
          <ShoppingBasket />
          Giỏ ({count})
        </button>
        <NavLink to={account}>
          <UserRound />
          Tài khoản
        </NavLink>
      </nav>
      <ShopPanel />
    </>
  );
}
function ShopPanel() {
  const { panel, show } = useShop();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!panel) return;
    const el = ref.current!;
    el.classList.remove("closing");
    el.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = prev;
    };
  }, [panel]);
  if (!panel) return null;
  const cart = panel === "cart";
  function dismiss() {
    const el = ref.current;
    if (
      !el ||
      cart ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      show(null);
      return;
    }
    if (el.classList.contains("closing")) return;
    el.classList.add("closing");
    const exit = el
      .getAnimations()
      .find(
        (a) => a instanceof CSSAnimation && a.animationName === "quick-out",
      );
    const finish = () => {
      if (useShop.getState().panel === panel && el.isConnected) show(null);
    };
    if (exit) void exit.finished.then(finish, finish);
    else finish();
  }
  return (
    <dialog
      ref={ref}
      aria-label={cart ? "Giỏ hàng" : "Chọn món nhanh"}
      className={cart ? "basket-panel" : "quick-panel"}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss();
      }}
    >
      <div className="panel-body">
        <button className="close-panel" aria-label="Đóng" onClick={dismiss}>
          <X />
        </button>
        {cart ? (
          <>
            <Cart />
            <Link className="full-cart" to="/cart">
              Xem trang giỏ hàng →
            </Link>
          </>
        ) : (
          <ProductPage quick={panel} />
        )}
      </div>
    </dialog>
  );
}
export function ShelfGrid({ products }: { products: Product[] }) {
  return (
    <div className="product-grid">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
export function Skeleton() {
  return (
    <div className="product-grid" aria-label="Đang tải sản phẩm" role="status">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="tea-skeleton" />
      ))}
    </div>
  );
}
export function Favorites() {
  const { liked } = useShelf();
  const { data = [], isPending, isError } = useDiscovery();
  const items = liked.flatMap((id) => data.filter((p) => p.id === id));
  return (
    <div className="section">
      <h1>Món yêu thích</h1>
      {isPending ? (
        <Skeleton />
      ) : isError ? (
        <Empty>Chưa tải được thực đơn.</Empty>
      ) : items.length ? (
        <ShelfGrid products={items} />
      ) : (
        <Empty>
          Nhấn trái tim để lưu món bạn thích trên thiết bị này.{" "}
          <Link className="text-link" to="/menu">
            Chọn món
          </Link>
        </Empty>
      )}
    </div>
  );
}
export function Offers({ apply }: { apply?: (code: string) => void }) {
  const { data = [], isPending, isError } = useOffers();
  const sales = useSales();
  const total = useCart(
    (s) => cartTotal(s.items) - promo(s.items, sales.data?.deals).discount,
  );
  const offers = [...data]
    .filter((o) => !apply || total >= o.min_order)
    .sort((a, b) => saving(b, total) - saving(a, total));
  if (apply && !offers.length) return null;
  return (
    <section className={apply ? "inline-deals" : "section deals"}>
      {apply ? (
        <h3>Mã phù hợp với giỏ hàng</h3>
      ) : (
        <>
          <h1>Ưu đãi hôm nay</h1>
          <Specials />
        </>
      )}
      {isPending
        ? "Đang tải…"
        : isError
          ? "Không tải được ưu đãi."
          : !offers.length
            ? "Hiện chưa có mã giảm giá."
            : offers.map((o) => (
                <article key={o.code}>
                  <TicketPercent />
                  <div>
                    <strong>
                      {o.code} · Giảm {discountText(o)}
                    </strong>
                    <small>
                      Đơn từ {money(o.min_order)}{" "}
                      {o.max_discount
                        ? " · Tối đa " + money(o.max_discount)
                        : ""}
                    </small>
                    {o.expires_at && (
                      <small>
                        Đến{" "}
                        {new Date(o.expires_at).toLocaleDateString("vi-VN", {
                          timeZone: "Asia/Ho_Chi_Minh",
                        })}
                      </small>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn light"
                    onClick={async () => {
                      if (apply) return apply(o.code);
                      try {
                        await navigator.clipboard.writeText(o.code);
                        toast.success("Đã sao chép " + o.code);
                      } catch {
                        toast("Mã giảm giá " + o.code);
                      }
                    }}
                  >
                    {apply ? "Áp dụng" : "Sao chép"}
                  </button>
                </article>
              ))}
      {!apply && (
        <Link className="btn" to="/menu">
          Chọn món <ArrowRight size={18} />
        </Link>
      )}
    </section>
  );
}
export function Showcase() {
  const { data: content } = useContent();
  const { data = [], isPending, isError, refetch } = useDiscovery();
  const { data: offers } = useOffers();
  const deal = offers?.[0];
  const user = useAuth((s) => s.user);
  const { data: ids = [] } = useQuery({
    queryKey: ["recommendations", user?.id],
    enabled: !!user,
    queryFn: async () => (await api.get<number[]>("/recommendations")).data,
  });
  const { seen } = useShelf();
  const { show, ask } = useShop();
  const byId = (list: number[]) =>
    list.flatMap((id) => data.filter((p) => p.id === id)).slice(0, 4);
  const trio = [
    data.find((p) => p.name === "Trà Đào") ||
      data.find((p) => p.name === drinks[0]),
    data.find((p) => p.name === "Trà Xanh Latte") ||
      data.find((p) => p.name === drinks[2]),
    data.find((p) => p.name === "Cà Phê Sữa") ||
      data.find((p) => p.name === drinks[3]),
  ];
  const best = data.filter((p) => p.featured).slice(0, 4);
  const personal = byId(ids);
  const related = data.filter(
    (p) =>
      !personal.includes(p) &&
      personal.some((i) => p.category_id === i.category_id),
  );
  const sections: [string, Product[]][] = [
    ["Dành riêng cho bạn", [...personal, ...related].slice(0, 4)],
    ["Món được yêu thích", best],
    ["Mới trên thực đơn", data.filter((p) => !best.includes(p)).slice(0, 4)],
  ];
  return (
    <div className="showcase">
      <section className="campaign">
        <CafeBanner
          content={content}
          products={data}
          peach={trio[0]}
          matcha={trio[1]}
        />
        <Link
          className="green"
          to={trio[1] ? "/products/" + trio[1].id : "/menu"}
        >
          <span>
            <Leaf size={16} /> GÓC MATCHA
          </span>
          <h2>
            {trio[1] || isPending ? (
              <>
                Matcha
                <br />
                latte
              </>
            ) : (
              <>
                Xem
                <br />
                thực đơn
              </>
            )}
          </h2>
          <i>
            <ArrowUpRight />
          </i>
        </Link>
        <Link className="yellow" to="/offers">
          <span>
            <TicketPercent size={18} /> ƯU ĐÃI HÔM NAY
          </span>
          <h2>{deal ? "Giảm " + discountText(deal) : "Xem ưu đãi"}</h2>
          <p>
            {deal
              ? "Cho đơn từ " + money(deal.min_order)
              : "Khám phá voucher và combo"}
          </p>
          <i>
            <ArrowUpRight />
          </i>
          <TicketPercent className="ticket-art" />
        </Link>
      </section>
      <section className="category-line">
        <div className="section-title">
          <h2>Khám phá danh mục</h2>
          <Link to="/menu">
            Xem tất cả <ArrowRight size={18} />
          </Link>
        </div>
        <Categories />
      </section>
      {isPending ? (
        <Skeleton />
      ) : isError ? (
        <Empty>
          Không tải được thực đơn.{" "}
          <button onClick={() => refetch()}>Thử lại</button>
        </Empty>
      ) : null}
      <HomeMenu products={data} />
      {sections.map(
        ([title, items]) =>
          items.length > 0 && (
            <section className="collection" key={title}>
              <div className="section-title">
                <h2>{title}</h2>
                <Link to="/menu">
                  Xem tất cả <ArrowRight size={18} />
                </Link>
              </div>
              <ShelfGrid products={items} />
            </section>
          ),
      )}
      {trio.some(Boolean) && (
        <section className="moment">
          <div className="scene">
            {trio.map(
              (p) =>
                p && (
                  <button
                    key={p.id}
                    type="button"
                    aria-label={"Chọn " + p.name}
                    onClick={() => show({ id: p.id })}
                  >
                    <img src={photo(p)} alt="" loading="lazy" />
                    <span className="scene-plus">
                      <Plus aria-hidden="true" />
                    </span>
                    <span className="scene-name">{p.name}</span>
                  </button>
                ),
            )}
          </div>
          <div>
            <Sparkles />
            <h2>Hôm nay bạn thích vị gì?</h2>
            <p>Chạm vào ly để chọn món hoặc hỏi trợ lý Zentea.</p>
            {["Thanh mát", "Ít ngọt", "Tỉnh táo", "Béo ngậy"].map((t) => (
              <button
                key={t}
                onClick={() =>
                  ask("Gợi ý đồ uống " + t.toLowerCase() + " giúp mình")
                }
              >
                {t} ↗
              </button>
            ))}
          </div>
        </section>
      )}
      {byId(seen).length > 0 && (
        <section className="collection">
          <h2>Vừa xem</h2>
          <ShelfGrid products={byId(seen)} />
        </section>
      )}
    </div>
  );
}
