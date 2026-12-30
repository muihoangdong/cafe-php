import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useQuery } from "@tanstack/react-query";
import { api, money } from "./api";
import { useAuth } from "./store";
import type { Product, Voucher, Topping } from "../types";

export const drinks = [
  "Trà đào cam sả",
  "Trà sữa ô long",
  "Matcha latte",
  "Cà phê sữa đá",
  "Trà vải hoa hồng",
  "Cold brew cam vàng",
  "Matcha dâu tươi",
  "Hồng trà sữa",
];
export function normalizeSearch(value: string) {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replaceAll("đ", "d");
}
export function matchProducts(
  items: Product[],
  term: string,
  category = "",
  max = "",
) {
  const query = normalizeSearch(term);
  return items.filter(
    (p) =>
      variantsForCategory(p, category).some(
        (v) => !max || v.price <= Number(max),
      ) && normalizeSearch(p.name).includes(query),
  );
}
export function variantsForCategory(
  product: Product,
  category?: string | number,
) {
  return category
    ? product.variants.filter(
        (variant) =>
          String(variant.category_id ?? product.category_id) ===
          String(category),
      )
    : product.variants;
}

export function photo(p: { name: string; image: string }) {
  const index = drinks.indexOf(p.name);
  const original = [
    "1556679343-c7306c1976bc",
    "1570968915860-54d5c301fa9f",
    "1515823064-d6e0c04616a7",
    "1461023058943-07fcbe16d735",
    "1544145945-f90425340c7e",
    "1517701604599-bb29b565090c",
    "1515823064-d6e0c04616a7",
    "1570968915860-54d5c301fa9f",
  ][index];
  const key = [
    "peach",
    "oolong",
    "matcha",
    "coffee",
    "rose",
    "cold",
    "berry",
    "black",
  ][index];
  return key &&
    p.image?.startsWith(
      "https://images.unsplash.com/photo-" +
        original +
        "?auto=format&fit=crop&w=800&q=85",
    )
    ? "/tea/" + key + ".jpg"
    : p.image || "/tea/garden.jpg";
}
export const minimum = (p: Product) =>
  money(Math.min(...p.variants.map((v) => v.price)));
export function useCatalogCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () =>
      (await api.get<import("../types").Category[]>("/categories")).data,
  });
}
export function useDiscovery() {
  return useQuery({
    queryKey: ["products", "discovery"],
    queryFn: async () => (await api.get<Product[]>("/discovery")).data,
  });
}
export type Offer = Pick<
  Voucher,
  | "code"
  | "description"
  | "min_order"
  | "type"
  | "value"
  | "max_discount"
  | "expires_at"
>;
export const saving = (o: Offer, total: number) =>
  Math.min(
    total,
    o.max_discount || Infinity,
    o.type === "percent" ? Math.floor((total * o.value) / 100) : o.value,
  );
export const discountText = (o: Offer) =>
  o.type === "percent" ? o.value + "%" : money(o.value);
export function useOffers() {
  const id = useAuth((s) => s.user?.id);
  return useQuery({
    queryKey: ["offers", id],
    queryFn: async () => (await api.get<Offer[]>("/offers")).data,
    staleTime: 0,
  });
}
type Panel = { id: number; size?: string } | "cart" | null;
export const useShop = create<{
  panel: Panel;
  show: (panel: Panel) => void;
  prompt: string;
  ask: (q: string) => void;
}>((set) => ({
  panel: null,
  show: (panel) => set({ panel }),
  prompt: "",
  ask: (prompt) => set({ prompt }),
}));
type Lists = { liked: number[]; seen: number[] };
const empty: Lists = { liked: [], seen: [] };
const shelf = create(
  persist<{
    lists: Record<string, Lists>;
    update: (key: string, list: Lists) => void;
  }>(
    (set) => ({
      lists: {},
      update: (key, list) =>
        set((s) => ({ lists: { ...s.lists, [key]: list } })),
    }),
    { name: "zentea-shelf" },
  ),
);
export function useShelf() {
  const key = String(useAuth((s) => s.user?.id) || "guest");
  const list = shelf((s) => s.lists[key] || empty);
  const update = shelf((s) => s.update);
  return {
    ...list,
    toggle: (id: number) =>
      update(key, {
        ...list,
        liked: list.liked.includes(id)
          ? list.liked.filter((n) => n !== id)
          : [id, ...list.liked],
      }),
    visit: (id: number) =>
      update(key, {
        ...list,
        seen: [id, ...list.seen.filter((n) => n !== id)].slice(0, 8),
      }),
  };
}
export function fly(image: string, source: Element) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const end = document.querySelector(".cart-link")?.getBoundingClientRect();
  if (!end) return;
  const start = source.getBoundingClientRect();
  const icon = document.createElement("img");
  icon.src = image;
  icon.className = "flying-cup";
  document.body.appendChild(icon);
  icon.animate(
    [
      { transform: "translate(" + start.x + "px," + start.y + "px)" },
      {
        transform: "translate(" + end.x + "px," + end.y + "px) scale(.25)",
        opacity: 0.3,
      },
    ],
    { duration: 580, easing: "ease-in-out" },
  ).onfinish = () => icon.remove();
}

export const productQuery = (id: string | undefined) => ({
  queryKey: ["product", id],
  queryFn: async () => (await api.get<Product>("/products/" + id)).data,
});
export const toppingsQuery = {
  queryKey: ["toppings"],
  queryFn: async () => (await api.get<Topping[]>("/toppings")).data,
  staleTime: 60000,
};
