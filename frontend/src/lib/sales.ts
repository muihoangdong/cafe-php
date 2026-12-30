import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, message } from "./api";
import { useAuth, normalizeItem, useCart } from "./store";
import type { Product, CartItem, Topping } from "../types";
export type Deal = {
  id: number;
  name: string;
  first_id: number;
  second_id?: number;
  percent: number;
  starts_at: string;
  ends_at: string;
};
export type Settings = {
  delivery_zones: string[];
  restrict_delivery: boolean;
  demo_payments: boolean;
  bank_transfer: boolean;
  opens: string;
  closes: string;
  accepting: boolean;
  fee: number;
};
export type Address = {
  id: number;
  label: string;
  recipient: string;
  phone: string;
  address: string;
  is_default: boolean;
};
export function useRead<T>(url: string, page = 1, poll = false) {
  const id = useAuth((s) => s.user?.id);
  return useQuery({
    queryKey: [url.startsWith("/admin") ? "admin" : "sales", url, id, page],
    queryFn: async () => (await api.get<T>(url, { params: { page } })).data,
    refetchInterval: poll ? 15000 : false,
  });
}
export function useSave() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      url,
      method = "post",
      data,
    }: {
      url: string;
      method?: string;
      data?: unknown;
    }) => api({ method, url, data }),
    onSuccess: async () => {
      await Promise.all(
        ["admin", "orders", "sales", "membership", "notices", "offers"].map(
          (k) => client.invalidateQueries({ queryKey: [k] }),
        ),
      );
      toast.success("Đã cập nhật");
    },
    onError: (e) => toast.error(message(e)),
  });
}
export function useSales() {
  return useRead<{ settings: Settings; deals: Deal[] }>("/sales", 1, true);
}
export function variants(list: Product[]) {
  return list.flatMap((p) =>
    p.variants.map((v) => ({
      ...v,
      label: p.name + " · " + v.size,
      product: p,
    })),
  );
}
export function putDrink(p: Product, id: number) {
  const v = p.variants.find((x) => x.id === id)!;
  useCart.getState().add(
    normalizeItem({
      variant_id: id,
      quantity: 1,
      product_id: p.id,
      name: p.name,
      size: v.size,
      price: v.price,
      image: v.image || p.image,
    }),
  );
}
export function promo(items: CartItem[], deals: Deal[] = [], now = Date.now()) {
  let discount = 0,
    name = "";
  for (const d of deals) {
    if (Date.parse(d.starts_at) > now || Date.parse(d.ends_at) <= now) continue;
    const count = (id: number) =>
      items.reduce((n, i) => n + (i.variant_id === id ? i.quantity : 0), 0);
    const price = (id: number) =>
      items.find((i) => i.variant_id === id)?.price || 0;
    const n = d.second_id
      ? Math.min(count(d.first_id), count(d.second_id))
      : count(d.first_id);
    const amount = Math.floor(
      (n *
        (price(d.first_id) + (d.second_id ? price(d.second_id) : 0)) *
        d.percent) /
        100,
    );
    if (amount > discount) {
      discount = amount;
      name = d.name;
    }
  }
  return { discount, name };
}
export function localDate(t: string) {
  return new Date(Date.parse(t) + 7 * 3600000).toISOString().slice(0, 16);
}

export async function refreshPrices(items: CartItem[]) {
  const [menu, toppings] = await Promise.all([
    api.get<Product[]>("/discovery"),
    api.get<Topping[]>("/toppings"),
  ]);
  const available = variants(menu.data);
  return items.map((item) => {
    const v = available.find((v) => v.id === item.variant_id);
    const extras = toppings.data.filter((t) =>
      item.toppings.some((old) => old.id === t.id),
    );
    if (!v || extras.length !== item.toppings.length)
      throw new Error("unavailable");
    return normalizeItem({
      ...item,
      name: v.product.name,
      price: v.price,
      image: v.image || v.product.image,
      toppings: extras,
    });
  });
}
