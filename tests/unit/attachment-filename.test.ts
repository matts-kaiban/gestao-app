import { describe, expect, it } from "vitest";
import { attachmentPath, sanitizeFileName } from "@/lib/data/attachments";

describe("sanitizeFileName", () => {
  it("tira acentos, espaços e símbolos e mantém a extensão", () => {
    expect(sanitizeFileName("Relatório final (v2).PDF")).toBe(
      "Relatorio-final-v2.pdf",
    );
    expect(sanitizeFileName("ação & reação #1.docx")).toBe(
      "acao-reacao-1.docx",
    );
  });

  it("não deixa barra, ponto-ponto nem caminho entrar na chave", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("etc-passwd");
    expect(sanitizeFileName("C:\\Users\\eu\\nota.txt")).toBe(
      "C-Users-eu-nota.txt",
    );
    expect(sanitizeFileName(".env")).toBe("env");
  });

  it("nome vazio ou só símbolos vira 'arquivo'", () => {
    expect(sanitizeFileName("")).toBe("arquivo");
    expect(sanitizeFileName("   ")).toBe("arquivo");
    expect(sanitizeFileName("###.png")).toBe("arquivo.png");
    expect(sanitizeFileName("😀😀")).toBe("arquivo");
  });

  it("corta nomes longos sem perder a extensão", () => {
    const long = `${"a".repeat(300)}.jpeg`;
    const out = sanitizeFileName(long);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out.endsWith(".jpeg")).toBe(true);
  });

  it("só a última extensão simples fica; o resto vira parte do nome", () => {
    expect(sanitizeFileName("foto.j p g")).toBe("foto-j-p-g");
    expect(sanitizeFileName("x.tar.gz")).toBe("x-tar.gz");
  });
});

describe("attachmentPath", () => {
  it("monta <user_id>/<task_id>/<uuid>-<nome limpo>", () => {
    expect(
      attachmentPath("user-1", "task-2", "Plano de ação.pdf", "uuid-3"),
    ).toBe("user-1/task-2/uuid-3-Plano-de-acao.pdf");
  });
});
