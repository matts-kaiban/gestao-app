import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("resolve conflito de classes Tailwind", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("mantém escala de tipo M3 junto com cor de texto", () => {
    expect(cn("text-title-m", "text-on-primary")).toBe(
      "text-title-m text-on-primary",
    );
    expect(cn("text-body-l", "text-label-s")).toBe("text-label-s");
  });

  it("mantém elevação M3 junto com cor de sombra", () => {
    expect(cn("shadow-elevation-3", "shadow-shadow")).toBe(
      "shadow-elevation-3 shadow-shadow",
    );
    expect(cn("shadow-elevation-1", "shadow-elevation-3")).toBe(
      "shadow-elevation-3",
    );
  });

  it("ignora valores falsos", () => {
    expect(cn("a", false && "b", undefined, "c")).toBe("a c");
  });
});
