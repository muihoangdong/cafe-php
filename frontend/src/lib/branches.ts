import { normalizeSearch } from "./shop";
import type { Point } from "./visit";

export type Branch = {
  id: string;
  name: string;
  district: string;
  city: string;
  address: string;
  point: Point;
  image: string;
};

export const branches: Branch[] = [
  {
    id: "phan-xich-long",
    name: "ZenTea – Phan Xích Long",
    district: "Cầu Kiệu",
    city: "Hồ Chí Minh",
    address: "103 Phan Xích Long, Cầu Kiệu, Hồ Chí Minh, Việt Nam",
    point: [10.7993807, 106.6861528],
    image: "/tea/summer.jpg",
  },
  {
    id: "nguyen-thi-minh-khai",
    name: "ZenTea – Nguyễn Thị Minh Khai",
    district: "Cầu Ông Lãnh",
    city: "Hồ Chí Minh",
    address:
      "223 Nguyễn Thị Minh Khai, Cầu Ông Lãnh, Hồ Chí Minh 76000, Việt Nam",
    point: [10.7670344, 106.683538],
    image: "/tea/green.jpg",
  },
  {
    id: "nguyen-thai-hoc",
    name: "ZenTea – Nguyễn Thái Học",
    district: "Bến Thành",
    city: "Hồ Chí Minh",
    address: "136 Nguyễn Thái Học, Bến Thành, Hồ Chí Minh 00700, Việt Nam",
    point: [10.7691697, 106.6950012],
    image: "/tea/garden.jpg",
  },
];

export function distanceKm(from: Point, to: Point) {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const a =
    Math.sin(rad(to[0] - from[0]) / 2) ** 2 +
    Math.cos(rad(from[0])) *
      Math.cos(rad(to[0])) *
      Math.sin(rad(to[1] - from[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function findBranches(
  query: string,
  area: string,
  origin: Point | null,
) {
  const text = normalizeSearch(query);
  const filtered = branches.filter(
    (branch) =>
      (!area || branch.city === area || branch.district === area) &&
      normalizeSearch(branch.name + " " + branch.address).includes(text),
  );
  return origin
    ? filtered.sort(
        (a, b) => distanceKm(origin, a.point) - distanceKm(origin, b.point),
      )
    : filtered;
}
