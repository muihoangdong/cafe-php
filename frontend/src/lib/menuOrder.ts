import type { Category, Product } from "../types";

const printedMenu: Record<string, string[]> = {
  "Milk Tea": [
    "Trà Sữa ZEN",
    "Trà Sữa ZEN Trân Châu Tươi",
    "Trà Sữa Ô Long",
    "Trà Sữa Ô Long Kem Mật Thốt Nốt",
    "Trà Sữa Ô Long Bồng Kem Mật Thốt Nốt",
  ],
  "Healthy Drink": [
    "Trà Sữa Kem Mật Thốt Nốt",
    "Trà Sữa Bồng Kem Mật Thốt Nốt",
    "Đá Me Hạt Đác - Handmade",
    "Trà Dứa Tươi",
    "Xoài Dứa Đá Xay",
    "Xoài Tươi Latte",
    "Trà Long Nhãn Hạt Sen Tươi",
    "Trà Tắc Mật Ong",
    "Trà Chanh",
    "Trà Chanh Mật Ong",
    "Trà Táo Thảo Mộc",
    "Trà Đào",
  ],
  Coffee: [
    "Cà Phê Đen",
    "Cà Phê Latte",
    "Bạc Xỉu",
    "Cà Phê Sữa",
    "Cà Phê Latte Kem Mật Thốt Nốt",
  ],
  "Special Drink": [
    "Sữa Tươi - Đường Đen - Trân Châu Hoàng Kim",
    "Rau Má Đậu Xanh",
    "Trà Xanh Latte",
    "Trà Xanh Đá Xay",
    "Hồng Trà Kem Mật Thốt Nốt",
    "Choco Đá Xay Bồng Kem Mật Thốt Nốt",
    "Choco Kem Mật Thốt Nốt",
    "Choco Sữa",
  ],
  Topping: [
    "Long Châu Phô Mai",
    "Trân Châu Tươi",
    "Bánh Flan",
    "Thạch Phô Mai",
    "Bồng Kem",
    "Hạnh Nhân",
    "Nho Khô",
    "Choco Chip",
    "Xốt Choco",
    "Trân Châu Tươi Nhỏ",
    "Kem Mật Thốt Nốt",
    "Bồng Kem Mật Thốt Nốt",
    "Hạt Sen Tươi",
    "Long Nhãn Tươi",
    "Đậu Xanh",
    "Đào Miếng",
    "Đậu Phộng",
    "Hạt Đác",
  ],
};

export function orderMenuProducts(products: Product[], categories: Category[]) {
  const categoryPositions = new Map(
    categories.map((category, index) => [category.id, index]),
  );
  const productPosition = (product: Product) => {
    const index = printedMenu[product.category.name]?.indexOf(product.name);
    return index === undefined || index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  const categoryPosition = (product: Product) =>
    categoryPositions.get(product.category_id) ?? categories.length;

  return [...products].sort(
    (a, b) =>
      categoryPosition(a) - categoryPosition(b) ||
      productPosition(a) - productPosition(b),
  );
}
