import { expect, it } from "vitest";
import { isAdmin, storedRole } from "./permissions";
it("only grants admin navigation to role 2", () => {
  expect(isAdmin(2)).toBe(true);
  for (const role of [1, 0, 3, undefined, "2"])
    expect(isAdmin(role)).toBe(false);
});
it("converts previous sessions without promoting unknown accounts", () => {
  expect(storedRole("admin")).toBe(2);
  expect(storedRole("customer")).toBe(1);
  expect(storedRole("unknown")).toBe(1);
});
