import { describe, expect, it } from "vitest";
import { isNavItemActive, NAV_ITEMS } from "@/components/nav-items";

describe("NAV_ITEMS", () => {
  // The map lives on the home page (DS-07); porras are reached only by direct link.
  it("exposes the three public dashboard sections", () => {
    expect(NAV_ITEMS.map((item) => item.href)).toEqual(["/", "/pactometro", "/historico"]);
  });
});

describe("isNavItemActive", () => {
  it("matches root route only on exact /", () => {
    expect(isNavItemActive("/", "/")).toBe(true);
    expect(isNavItemActive("/pactometro", "/")).toBe(false);
    expect(isNavItemActive("/mapa", "/")).toBe(false);
  });

  it("matches exact section routes and nested routes", () => {
    expect(isNavItemActive("/pactometro", "/pactometro")).toBe(true);
    expect(isNavItemActive("/historico", "/historico")).toBe(true);
    expect(isNavItemActive("/porras/admin", "/porras")).toBe(true);
    expect(isNavItemActive("/pactometro", "/historico")).toBe(false);
    expect(isNavItemActive("/historicos", "/historico")).toBe(false);
  });
});
