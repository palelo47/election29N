import { describe, expect, it } from "vitest";
import { isNavItemActive, NAV_ITEMS } from "@/components/nav-items";

describe("NAV_ITEMS", () => {
  it("exposes the four dashboard sections", () => {
    expect(NAV_ITEMS.map((item) => item.href)).toEqual(["/", "/historico", "/mapa", "/porra"]);
  });
});

describe("isNavItemActive", () => {
  it("matches root route only on exact /", () => {
    expect(isNavItemActive("/", "/")).toBe(true);
    expect(isNavItemActive("/mapa", "/")).toBe(false);
  });

  it("matches exact section routes and nested map scopes", () => {
    expect(isNavItemActive("/historico", "/historico")).toBe(true);
    expect(isNavItemActive("/mapa", "/mapa")).toBe(true);
    expect(isNavItemActive("/mapa/madrid", "/mapa")).toBe(true);
    expect(isNavItemActive("/porra", "/mapa")).toBe(false);
    expect(isNavItemActive("/mapas", "/mapa")).toBe(false);
  });
});
