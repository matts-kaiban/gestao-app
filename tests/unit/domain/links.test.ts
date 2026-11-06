import { describe, expect, it } from "vitest";
import { linkLabel, normalizeLinkUrl } from "@/lib/domain/links";

describe("normalizeLinkUrl", () => {
  it("aceita http(s) e completa o esquema que falta com https", () => {
    expect(normalizeLinkUrl("https://figma.com/file/abc")).toBe(
      "https://figma.com/file/abc",
    );
    expect(normalizeLinkUrl("  github.com/matheus/gestao  ")).toBe(
      "https://github.com/matheus/gestao",
    );
    expect(normalizeLinkUrl("http://localhost:3000")).toBe(
      "http://localhost:3000/",
    );
  });

  it("recusa vazio, espaços, esquemas perigosos e endereços sem domínio", () => {
    expect(normalizeLinkUrl("   ")).toBeNull();
    expect(normalizeLinkUrl("figma com")).toBeNull();
    expect(normalizeLinkUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeLinkUrl("ftp://exemplo.com")).toBeNull();
    expect(normalizeLinkUrl("rascunho")).toBeNull();
  });
});

describe("linkLabel", () => {
  it("usa o nome dado ou o domínio sem www", () => {
    expect(linkLabel({ url: "https://figma.com/x", label: " Figma " })).toBe(
      "Figma",
    );
    expect(
      linkLabel({ url: "https://www.drive.google.com/a", label: null }),
    ).toBe("drive.google.com");
    expect(linkLabel({ url: "https://github.com", label: "  " })).toBe(
      "github.com",
    );
  });
});
