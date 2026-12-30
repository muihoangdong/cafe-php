import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Heart, Leaf, Plus, Star } from "lucide-react";
import type { Product } from "./types";
import {
  productQuery,
  toppingsQuery,
  photo,
  minimum,
  variantsForCategory,
  useDiscovery,
  useShelf,
  useShop,
} from "./lib/shop";
export function Logo() {
  return (
    <Link className="logo" to="/">
      <Leaf size={25} />
      <span>
        zentea<span className="logo-dot">.</span>
      </span>
    </Link>
  );
}
export function ProductCard({
  product,
  labeledQuick = false,
  category,
}: {
  product: Product;
  labeledQuick?: boolean;
  category?: number | string;
}) {
  const { pathname } = useLocation();
  const { liked, toggle } = useShelf();
  const show = useShop((s) => s.show);
  const { data = [] } = useDiscovery();
  const p = product;
  const shown = category ? variantsForCategory(p, category)[0] : undefined;
  const displayed = { ...p, image: shown?.image || p.image };
  const client = useQueryClient();
  function prepare() {
    void client.prefetchQuery(productQuery(String(p.id)));
    void client.prefetchQuery(toppingsQuery);
  }
  const saved = liked.includes(p.id);
  const second: Record<string, string> = {
    "Trà đào cam sả": "summer",
    "Matcha latte": "green",
    "Trà sữa ô long": "milk",
  };
  return (
    <article
      className="drink-card"
      onMouseEnter={prepare}
      onFocus={prepare}
      onPointerDown={prepare}
    >
      <Link
        to={
          "/products/" +
          p.id +
          (shown ? "?size=" + encodeURIComponent(shown.size) : "")
        }
        state={{ fromMenu: pathname === "/menu" }}
      >
        <div
          className={
            p.category.name === "Topping"
              ? "drink-photo topping-photo"
              : "drink-photo"
          }
        >
          <img src={photo(displayed)} loading="lazy" alt={p.name} />
          {second[p.name] && photo(p) !== p.image && (
            <img
              className="alt-drink"
              src={"/tea/" + second[p.name] + ".jpg"}
              alt=""
              loading="lazy"
            />
          )}
          {p.best_seller ? (
            <span>Bán chạy</span>
          ) : p.featured ? (
            <span>Yêu thích</span>
          ) : data.slice(0, 2).some((item) => item.id === p.id) ? (
            <span>Mới</span>
          ) : null}
        </div>
        <h3>{p.name}</h3>
        <p>{shown?.description || p.description}</p>
        {!!p.reviews_count && (
          <small>
            <Star size={14} fill="#f5cb5c" />
            {Number(p.reviews_avg_rating).toFixed(1)} ({p.reviews_count})
          </small>
        )}
        <strong>
          {shown ? minimum({ ...p, variants: [shown] }) : minimum(p)}
        </strong>
      </Link>
      <button
        className="love"
        aria-label={(saved ? "Bỏ yêu thích " : "Yêu thích ") + p.name}
        aria-pressed={saved}
        onClick={() => toggle(p.id)}
      >
        <Heart size={19} fill={saved ? "currentColor" : "none"} />
      </button>
      <button
        className={labeledQuick ? "pick labeled-pick" : "pick"}
        aria-label={"Chọn nhanh " + p.name}
        onClick={() => show({ id: p.id, size: shown?.size })}
      >
        <Plus />
        {labeledQuick && <span>Xem nhanh</span>}
      </button>
    </article>
  );
}
export function Loading() {
  return <div className="empty">Đang tải dữ liệu…</div>;
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function Pager({
  page,
  last,
  onChange,
}: {
  page: number;
  last: number;
  onChange: (p: number) => void;
}) {
  return last > 1 ? (
    <div className="pager">
      <button disabled={page === 1} onClick={() => onChange(page - 1)}>
        Trang trước
      </button>
      <span>
        {page} / {last}
      </span>
      <button disabled={page === last} onClick={() => onChange(page + 1)}>
        Trang sau
      </button>
    </div>
  ) : null;
}
