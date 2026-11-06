import { describe, expect, it } from "vitest";
import { tagSwatch } from "@/components/tasks/TagLabel";

describe("tagSwatch", () => {
  it("nome de cor do tema vira classe de token", () => {
    expect(tagSwatch("Primary")).toEqual({ className: "bg-primary" });
  });

  it("hexadecimal vira só variável CSS, nunca classe", () => {
    expect(tagSwatch("#A1b2C3")).toEqual({
      className: "bg-(--tag-color)",
      style: { "--tag-color": "#a1b2c3" },
    });
  });

  it("valor desconhecido, vazio ou perigoso fica sem cor", () => {
    expect(tagSwatch(null)).toEqual({});
    expect(tagSwatch("")).toEqual({});
    expect(tagSwatch("red")).toEqual({});
    expect(tagSwatch("#fff; background:url(x)")).toEqual({});
    expect(tagSwatch("constructor")).toEqual({});
  });
});
