import { describe, expect, it } from "vitest";
import { hedgeFlow, interpolate, simulate } from "./hedge-sim";

const flat = (value: number) => Array.from({ length: 61 }, (_, index) => ({ spot: 70 + index, netGex: value }));

describe("dealer hedge simulation", () => {
  it("interpolates and refuses prices outside the grid", () => {
    expect(interpolate([{ spot: 1, netGex: 0 }, { spot: 3, netGex: 2 }], 2)).toBe(1);
    expect(interpolate(flat(1), 200)).toBeNull();
  });
  it("long gamma means dealers sell a rally; short gamma means they buy it", () => {
    expect(hedgeFlow(flat(1e9), 100, 101)!).toBeLessThan(0);
    expect(hedgeFlow(flat(-1e9), 100, 101)!).toBeGreaterThan(0);
    // A 1% move against $1B per 1% of long gamma is about $1B of selling.
    expect(Math.abs(hedgeFlow(flat(1e9), 100, 101)! + 1e9)).toBeLessThan(2e7);
  });
  it("steps through strike levels toward the target", () => {
    const levels = simulate(flat(-5e8), 100, 105);
    expect(levels.map((level) => level.price)).toEqual([102.5, 105]);
    expect(levels.every((level) => level.regime === "short")).toBe(true);
  });
});
