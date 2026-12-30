import { describe, expect, it } from "vitest";
import { googleDirections, parsePoint } from "./visit";

describe("chỉ đường ZenTea", () => {
  it("phân biệt tọa độ hợp lệ và địa chỉ", () => {
    expect(parsePoint("10.7769, 106.7009")).toEqual([10.7769, 106.7009]);
    expect(parsePoint("22 Quận 1")).toBeNull();
    expect(parsePoint("91, 106")).toBeNull();
    expect(parsePoint("10, 200")).toBeNull();
  });
  it("mở đúng kiểu tuyến và giữ nguyên địa chỉ Unicode", () => {
    const parsed = new URL(
      googleDirections("ZenTea, TP.HCM", "Bến Thành", "car"),
    );
    expect(parsed.searchParams.get("destination")).toBe("ZenTea, TP.HCM");
    expect(parsed.searchParams.get("origin")).toBe("Bến Thành");
    expect(parsed.searchParams.get("travelmode")).toBe("driving");
    expect(
      new URL(googleDirections("ZenTea", "", "foot")).searchParams.has(
        "origin",
      ),
    ).toBe(false);
  });
});
