import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { parsePwaColors } from "@/lib/design/pwa-colors";
import {
  clearDraft,
  DRAFT_KEY,
  readDraft,
  writeDraft,
} from "@/components/inbox/draft";
import { normalizeCapture } from "@/lib/data/inbox";

describe("normalizeCapture", () => {
  it("rejeita texto só com espaços", () => {
    expect(normalizeCapture("   ")).toBeNull();
    expect(normalizeCapture("\n\t ")).toBeNull();
    expect(normalizeCapture("")).toBeNull();
  });

  it("aplica trim", () => {
    expect(normalizeCapture("  ideia \n")).toBe("ideia");
  });

  it("mantém quebras de linha no meio da ideia", () => {
    expect(normalizeCapture(" linha 1\nlinha 2 ")).toBe("linha 1\nlinha 2");
  });
});

describe("manifesto PWA", () => {
  it("é standalone, pt-BR e tem o atalho Capturar", () => {
    const m = manifest();
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("pt-BR");
    expect(m.start_url).toBe("/hoje");
    expect(m.shortcuts).toEqual([
      expect.objectContaining({ name: "Capturar", url: "/capturar" }),
    ]);
    expect(m.icons?.map((i) => i.purpose)).toContain("maskable");
  });

  it("usa as cores dos tokens gerados", () => {
    const css = readFileSync("styles/m3-tokens.css", "utf8");
    const { primary, surface } = parsePwaColors(css);
    const m = manifest();
    expect(m.theme_color).toBe(primary);
    expect(m.background_color).toBe(surface);
  });
});

function fakeStorage(overrides: Partial<Storage> = {}) {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    ...overrides,
  } as Storage;
  vi.stubGlobal("localStorage", storage);
  return data;
}

describe("rascunho da captura", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("grava, lê e limpa em localStorage['captura-rascunho']", () => {
    const data = fakeStorage();
    writeDraft("ideia perdida");
    expect(DRAFT_KEY).toBe("captura-rascunho");
    expect(data.get("captura-rascunho")).toBe("ideia perdida");
    expect(readDraft()).toBe("ideia perdida");
    clearDraft();
    expect(readDraft()).toBe("");
  });

  it("nunca lança quando o localStorage falha", () => {
    const boom = () => {
      throw new Error("bloqueado");
    };
    fakeStorage({ getItem: boom, setItem: boom, removeItem: boom });
    expect(() => writeDraft("x")).not.toThrow();
    expect(() => clearDraft()).not.toThrow();
    expect(readDraft()).toBe("");
  });
});
