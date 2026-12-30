import { CafeEvents } from "./CafeExperience";
import { orderMenuProducts } from "./lib/menuOrder";
import {
  photo,
  fly,
  useCatalogCategories,
  useDiscovery,
  matchProducts,
  useShelf,
  useShop,
  productQuery,
  toppingsQuery,
} from "./lib/shop";
import { Showcase, Skeleton } from "./Storefront";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Leaf, Search, Plus, Minus, Star, Heart } from "lucide-react";
import { toast } from "sonner";
import { api, message, money } from "./lib/api";
import {
  useCart,
  useAuth,
  sugarPresets,
  isValidSugar,
  iceLabel,
  normalizeItem,
} from "./lib/store";
import { useListParams } from "./lib/navigation";
import { useProductRealtime } from "./Realtime";
import { ProductCard, Empty, Pager } from "./components";
import type { Product, Category, Sugar, Ice } from "./types";

const ratingLabel = [
  "",
  "Chưa hài lòng",
  "Tạm được",
  "Ổn",
  "Ngon",
  "Tuyệt vời",
];

/**
 * Ô tự nhập mức đường (0-100%, bước 5%) bên cạnh các mức gợi ý sẵn.
 * Số hợp lệ được áp dụng ngay khi gõ; rời ô với số lẻ thì làm tròn về bước 5% gần nhất.
 */
function SugarInput({
  value,
  onChange,
}: {
  value: Sugar;
  onChange: (sugar: Sugar) => void;
}) {
  const [text, setText] = useState(sugarPresets.includes(value) ? "" : value);
  const [note, setNote] = useState("");
  const [lastValue, setLastValue] = useState(value);
  // Mức đường đổi từ bên ngoài (khách bấm một mức gợi ý sẵn) thì xóa ô tự nhập.
  // Khách gõ đúng một mức có sẵn, ví dụ 30, thì giữ nguyên chữ đang gõ.
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== text && text !== "") {
      setText("");
      setNote("");
    }
  }
  function commit() {
    if (text === "") {
      // Xóa trống ô khi đang dùng mức tự nhập: quay về mức mặc định để luôn có một lựa chọn.
      if (!sugarPresets.includes(value)) {
        onChange("100");
        setNote("Đã về mức mặc định 100%.");
      } else setNote("");
      return;
    }
    const n = Math.min(100, Math.max(0, Math.round(Number(text) / 5) * 5));
    if (String(n) !== text) setNote("Đã làm tròn về " + n + "% (bước 5%).");
    setText(String(n));
    onChange(String(n));
  }
  return (
    <>
      {/* Lời nhắc nằm trên dòng riêng của hàng chip, không đè ra ngoài khung trang. */}
      {note && (
        <small className="chip-note" role="status">
          {note}
        </small>
      )}
      <span
        className={
          "chip-input" + (text !== "" && text === value ? " selected" : "")
        }
      >
        <input
          aria-label="Tự chọn mức đường (%)"
          inputMode="numeric"
          placeholder="Tự chọn"
          maxLength={3}
          value={text}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, "");
            setText(next);
            setNote("");
            if (isValidSugar(next)) onChange(next);
          }}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
        %
      </span>
    </>
  );
}

/** Chọn số sao bằng cách bấm từng ngôi sao; rê chuột để xem trước, dùng phím mũi tên được. */
function StarPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="star-picker">
      <div
        role="radiogroup"
        aria-label="Số sao"
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={n + " sao"}
            // Chỉ sao đang chọn nằm trong thứ tự Tab, các sao khác chuyển bằng phím mũi tên.
            tabIndex={value === n ? 0 : -1}
            className={n <= shown ? "on" : ""}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n)}
            onKeyDown={(e) => {
              const step =
                e.key === "ArrowRight" || e.key === "ArrowUp"
                  ? 1
                  : e.key === "ArrowLeft" || e.key === "ArrowDown"
                    ? -1
                    : 0;
              if (!step) return;
              e.preventDefault();
              const next = Math.min(5, Math.max(1, value + step));
              onChange(next);
              (
                e.currentTarget.parentElement?.children[next - 1] as
                  HTMLElement | undefined
              )?.focus();
            }}
          >
            <Star size={30} />
          </button>
        ))}
      </div>
      <span aria-hidden="true">{ratingLabel[shown]}</span>
    </div>
  );
}
export function useToppings() {
  return useQuery(toppingsQuery);
}
export function Home() {
  return (
    <>
      <Showcase />
      <section className="story section" id="story">
        <img
          src="https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1000&q=85"
          alt="Không gian cà phê và những phút giây bình yên"
          loading="lazy"
        />
        <div>
          <span className="eyebrow">CHUYỆN CỦA ZENTEA</span>
          <h2>
            Những điều giản dị,
            <br />
            làm nên một ngày đẹp.
          </h2>
          <p>
            Zentea bắt đầu từ niềm yêu thích những lá trà thơm và những cuộc trò
            chuyện không vội. Mỗi ly nước được chăm chút để bạn tìm thấy một
            khoảng nghỉ của riêng mình.
          </p>
          <Link className="btn light" to="/menu">
            Tìm hương vị của bạn
          </Link>
        </div>
      </section>
      <CafeEvents />
      <section className="promo">
        <Leaf size={36} />
        <h2>Hẹn nhau một ly trà nhé.</h2>
        <p>Trà trái cây thanh mát, matcha dịu êm hay cà phê đậm đà?</p>
        <Link className="btn" to="/menu">
          Đặt món ngay
        </Link>
      </section>
    </>
  );
}
export function MenuPage() {
  const { page, setPage, filter } = useListParams();
  const [search, setSearch] = filter("search");
  const [category, setCategory] = filter("category");
  const [price, setPrice] = filter("max_price");
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.get<Category[]>("/categories")).data,
  }).data;
  const { data: items = [], isPending, isError, refetch } = useDiscovery();
  const filtered = orderMenuProducts(
    matchProducts(items, search, category, price),
    categories || [],
  );
  const last = Math.max(1, Math.ceil(filtered.length / 12));
  const current = Math.min(page, last);
  const visible = filtered.slice((current - 1) * 12, current * 12);
  return (
    <div className="section">
      <div className="page-heading">
        <span className="eyebrow">PHA MỚI MỖI NGÀY</span>
        <h1>Thực đơn Zentea</h1>
        <p>Hương vị tự nhiên, niềm vui giản dị.</p>
      </div>
      <div className="filter-bar">
        <div className="tabs">
          <button
            className={!category ? "selected" : ""}
            onClick={() => setCategory("")}
          >
            Tất cả
          </button>
          {categories?.map((c) => (
            <button
              key={c.id}
              className={category === String(c.id) ? "selected" : ""}
              onClick={() => setCategory(String(c.id))}
            >
              {c.name}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={18} />
          <input
            aria-label="Tìm món"
            placeholder="Tìm món bạn thích…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          aria-label="Khoảng giá"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        >
          <option value="">Mọi mức giá</option>
          <option value="40000">Đến 40.000đ</option>
          <option value="50000">Đến 50.000đ</option>
        </select>
      </div>
      {isPending ? (
        <Skeleton />
      ) : isError ? (
        <Empty>
          Chưa tải được thực đơn.{" "}
          <button onClick={() => refetch()}>Thử lại</button>
        </Empty>
      ) : visible.length ? (
        <>
          <p className="muted">{filtered.length} hương vị để bạn lựa chọn</p>
          <div className="product-grid">
            {visible.map((p) => (
              <ProductCard key={p.id} product={p} category={category} />
            ))}
          </div>
          <Pager page={current} last={last} onChange={setPage} />
        </>
      ) : (
        <Empty>Chưa tìm thấy món phù hợp.</Empty>
      )}
    </div>
  );
}
export function ProductPage({
  quick,
}: {
  quick?: { id: number; size?: string };
}) {
  const params = useParams();
  const id = quick ? String(quick.id) : params.id;
  const { visit, liked, toggle } = useShelf();
  const show = useShop((s) => s.show);
  const { state } = useLocation();
  const navigate = useNavigate();
  useProductRealtime(id);
  const { search: productSearch } = useLocation();
  const [size, setSize] = useState(
    quick?.size || new URLSearchParams(productSearch).get("size") || "M",
  );
  const [quantity, setQuantity] = useState(1);
  const [sugar, setSugar] = useState<Sugar>("100");
  const [ice, setIce] = useState<Ice>("100");
  const [picked, setPicked] = useState<number[]>([]);
  const toppings = useToppings().data || [];
  const categories = useCatalogCategories().data || [];
  const [rating, setRating] = useState(5);
  const [picture, setPicture] = useState<File>();
  const [resetFile, reset] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const add = useCart((s) => s.add);
  const user = useAuth((s) => s.user);
  const { data: p, isPending, isError } = useQuery(productQuery(id));
  useEffect(() => {
    if (p) visit(p.id);
  }, [p?.id]);
  if (isPending)
    return (
      <div className="section" role="status" aria-label="Đang tải sản phẩm">
        <div className="product-detail">
          <div className="detail-image tea-placeholder" />
          <div className="tea-placeholder detail-options" />
        </div>
      </div>
    );
  if (isError || !p) return <Empty>Không tìm thấy sản phẩm.</Empty>;
  const variant = p.variants.find((v) => v.size === size) || p.variants[0];
  const category =
    categories.find((item) => item.id === variant.category_id) || p.category;
  const reviewProductId = p.id;
  const displayPhoto = photo({ ...p, image: variant.image || p.image });
  const fixedPortion = variant.size === "Phần";
  const chosen = fixedPortion
    ? []
    : toppings.filter((t) => picked.includes(t.id));
  const unit = variant.price + chosen.reduce((n, t) => n + t.price, 0);
  function toggleTopping(id: number) {
    setPicked((list) =>
      list.includes(id)
        ? list.filter((x) => x !== id)
        : list.length < 3
          ? [...list, id]
          : (toast("Mỗi ly chọn tối đa 3 topping"), list),
    );
  }
  async function review() {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("rating", String(rating));
      fd.append("comment", comment);
      if (picture) fd.append("image", picture);
      await api.post("/products/" + reviewProductId + "/reviews", fd);
      setPicture(undefined);
      reset((n) => n + 1);
      toast.success("Đã gửi đánh giá, đang chờ duyệt.");
      setComment("");
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="section">
      {!quick && (
        <div className="breadcrumb">
          {state?.fromMenu ? (
            <button onClick={() => navigate(-1)}>← Quay lại thực đơn</button>
          ) : (
            <Link to="/menu">Thực đơn</Link>
          )}{" "}
          / {p.name}
        </div>
      )}
      <div className="product-detail">
        <img
          className={
            category.name === "Topping"
              ? "detail-image topping-photo"
              : "detail-image"
          }
          src={displayPhoto}
          alt={p.name}
        />
        <div>
          <span className="eyebrow">{category.name}</span>
          <div className="row-between">
            <h1>{p.name}</h1>
            <button
              aria-label="Yêu thích"
              aria-pressed={liked.includes(p.id)}
              onClick={() => toggle(p.id)}
            >
              <Heart fill={liked.includes(p.id) ? "currentColor" : "none"} />
            </button>
          </div>
          {quick && (
            <Link
              className="text-link"
              to={`/products/${p.id}?size=${encodeURIComponent(variant.size)}`}
            >
              Xem chi tiết · {p.reviews?.length || 0} đánh giá
            </Link>
          )}
          <p>{variant.description || p.description}</p>
          <div className="detail-price">{money(unit)}</div>
          {!fixedPortion && (
            <>
              <label>Chọn kích cỡ</label>
              <div className="sizes">
                {[...p.variants]
                  .sort((a, b) => "SML".indexOf(a.size) - "SML".indexOf(b.size))
                  .map((v) => (
                    <button
                      className={v.id === variant.id ? "selected" : ""}
                      key={v.id}
                      onClick={() => setSize(v.size)}
                    >
                      {v.size}
                      {v.volume_ml ? " · " + v.volume_ml + " ml" : ""}
                      <small>{money(v.price)}</small>
                    </button>
                  ))}
              </div>
              <label>Mức đường</label>
              <div className="chips">
                {sugarPresets.map((v) => (
                  <button
                    key={v}
                    className={sugar === v ? "selected" : ""}
                    onClick={() => setSugar(v)}
                  >
                    {v === "0" ? "Không" : v + "%"}
                  </button>
                ))}
                <SugarInput value={sugar} onChange={setSugar} />
              </div>
              <label>Mức đá</label>
              <div className="chips">
                {(Object.keys(iceLabel) as Ice[]).map((v) => (
                  <button
                    key={v}
                    className={ice === v ? "selected" : ""}
                    onClick={() => setIce(v)}
                  >
                    {iceLabel[v]}
                  </button>
                ))}
              </div>
              {toppings.length > 0 && (
                <>
                  <label>Topping (tối đa 3)</label>
                  <div className="chips">
                    {toppings.map((t) => (
                      <button
                        key={t.id}
                        aria-pressed={picked.includes(t.id)}
                        className={picked.includes(t.id) ? "selected" : ""}
                        onClick={() => toggleTopping(t.id)}
                      >
                        {t.name}
                        <small>+{money(t.price)}</small>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          <div className="buy-row">
            <div className="quantity">
              <button
                aria-label="Giảm"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
              >
                <Minus size={16} />
              </button>
              {quantity}
              <button
                aria-label="Tăng"
                onClick={() => setQuantity(Math.min(99, quantity + 1))}
              >
                <Plus size={16} />
              </button>
            </div>
            <button
              className="btn"
              onClick={(event) => {
                fly(displayPhoto, event.currentTarget);
                add(
                  normalizeItem({
                    variant_id: variant.id,
                    product_id: p.id,
                    name: p.name,
                    size: variant.size,
                    price: variant.price,
                    quantity,
                    image: variant.image || p.image,
                    sugar: fixedPortion ? "100" : sugar,
                    ice: fixedPortion ? "100" : ice,
                    toppings: chosen,
                  }),
                );
                if (quick) show(null);
                toast.success("Đã thêm vào giỏ hàng");
              }}
            >
              Thêm vào giỏ · {money(unit * quantity)}
            </button>
          </div>
          {!fixedPortion && (
            <div className="detail-promise">
              <Leaf size={18} /> Pha mới khi bạn đặt · Nguyên liệu chọn lọc
            </div>
          )}
        </div>
      </div>
      {!quick && (
        <section className="reviews">
          <h2>Những lời thương gửi Zentea</h2>
          {p.reviews?.length ? (
            p.reviews.map((r) => (
              <article key={r.id}>
                <strong>{r.user.name}</strong>
                <span className="stars">{"★".repeat(r.rating)}</span>
                <p>{r.comment}</p>
                {r.image && (
                  <a href={r.image} target="_blank" rel="noreferrer">
                    <img src={r.image} alt="Ảnh đánh giá" width={140} />
                  </a>
                )}
              </article>
            ))
          ) : (
            <p className="muted">Chưa có đánh giá được duyệt.</p>
          )}
          {user ? (
            <div className="review-form">
              <h3>Chia sẻ trải nghiệm của bạn</h3>
              <p className="muted">
                Dành cho khách đã hoàn tất đơn mua món này.
              </p>
              <label>
                Ảnh đánh giá · tối đa 4 MB
                <input
                  key={resetFile}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPicture(e.target.files?.[0])}
                />
              </label>
              <StarPicker value={rating} onChange={setRating} />
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Bạn cảm nhận thế nào về món này?"
              />
              <button
                className="btn"
                disabled={busy || comment.length < 3}
                onClick={review}
              >
                Gửi đánh giá
              </button>
            </div>
          ) : (
            <Link to="/login">Đăng nhập để viết đánh giá</Link>
          )}
        </section>
      )}
    </div>
  );
}
