import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ICON_NAMES, materialSymbolsHref } from "@/lib/design/icons";

describe("ICON_NAMES", () => {
  it("ICON_NAMES sem repetição e em ordem alfabética", () => {
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
    expect([...ICON_NAMES]).toEqual([...ICON_NAMES].sort());
    for (const name of ICON_NAMES) expect(name).toMatch(/^[a-z0-9_]+$/);
  });
});

describe("materialSymbolsHref", () => {
  it("materialSymbolsHref inclui família Outlined, eixos e icon_names", () => {
    const url = new URL(materialSymbolsHref(["settings", "add", "inbox"]));
    expect(url.origin).toBe("https://fonts.googleapis.com");
    expect(url.pathname).toBe("/css2");
    // Eixos em ordem exigida pelo css2: minúsculos e depois maiúsculos.
    expect(url.searchParams.get("family")).toBe(
      "Material Symbols Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0",
    );
    expect(url.searchParams.get("icon_names")).toBe("add,inbox,settings");
    expect(url.searchParams.get("display")).toBe("block");
  });

  it("sem argumento usa todos os ICON_NAMES, sem repetir", () => {
    const url = new URL(materialSymbolsHref());
    expect(url.searchParams.get("icon_names")).toBe(ICON_NAMES.join(","));
    const repeated = new URL(materialSymbolsHref(["add", "add"]));
    expect(repeated.searchParams.get("icon_names")).toBe("add");
  });
});

describe("biblioteca de ícones", () => {
  it("só Material Symbols: nenhuma outra biblioteca no package.json", () => {
    const pkg = JSON.parse(
      readFileSync(
        path.resolve(import.meta.dirname, "../../../package.json"),
        "utf8",
      ),
    ) as { dependencies?: object; devDependencies?: object };
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    const forbidden =
      /lucide|@tabler\/icons|hugeicons|phosphor-icons|remixicon|react-icons|fortawesome|heroicons/;
    expect(deps.filter((dep) => forbidden.test(dep))).toEqual([]);
  });
});
