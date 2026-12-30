import { expect, it } from "vitest";
import { branches, distanceKm, findBranches } from "./branches";

it("lọc cơ sở theo tên không dấu, địa chỉ và phường", () => {
  expect(
    findBranches("nguyen thi minh khai", "", null).map((branch) => branch.id),
  ).toEqual(["nguyen-thi-minh-khai"]);
  expect(findBranches("136", "Cầu Kiệu", null)).toEqual([]);
  expect(findBranches("", "Bến Thành", null)[0].id).toBe("nguyen-thai-hoc");
});

it("xếp cơ sở theo khoảng cách địa lý từ vị trí khách", () => {
  const origin = branches[2].point;
  expect(distanceKm(origin, origin)).toBe(0);
  expect(findBranches("", "", origin)[0].id).toBe("nguyen-thai-hoc");
});
