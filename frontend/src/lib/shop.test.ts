import { expect, it } from "vitest";
import { matchProducts, photo, saving } from "./shop";
import type { Product } from "../types";

const tea: Product = {
  id: 1,
  name: "Trà đào cam sả",
  image: "/storage/tea.jpg",
  category: { id: 2, name: "Trà", products_count: 1 },
  category_id: 2,
  active: true,
  featured: true,
  description: "",
  variants: [
    { id: 1, size: "S", price: 42000 },
    { id: 2, size: "M", price: 48000 },
  ],
};

it("lọc tên không dấu cùng danh mục và khoảng giá", () => {
  expect(matchProducts([tea], " TRA DAO ", "2", "42000")).toEqual([tea]);
  expect(matchProducts([tea], "đào", "2", "40000")).toEqual([]);
  expect(matchProducts([tea], "đào", "3")).toEqual([]);
});
it("giữ ảnh riêng của món do quản trị viên cập nhật", () => {
  expect(photo(tea)).toBe(tea.image);
});
it("xếp ưu đãi theo tiền giảm thực tế sau giới hạn", () => {
  expect(
    saving(
      {
        code: "X",
        type: "percent",
        min_order: 0,
        value: 20,
        max_discount: 15000,
      },
      100000,
    ),
  ).toBe(15000);
  expect(
    saving({ code: "Y", type: "fixed", min_order: 0, value: 90000 }, 40000),
  ).toBe(40000);
});
