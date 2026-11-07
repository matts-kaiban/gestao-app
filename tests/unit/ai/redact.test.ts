import { describe, expect, it } from "vitest";
import {
  ERROR_DETAIL_MAX,
  redactSecrets,
  safeErrorDetail,
  stripSentText,
} from "@/lib/ai/redact";

describe("redactSecrets", () => {
  it("remove URLs, strings de conexão, chaves e tokens", () => {
    const messages = [
      "falhou em https://generativelanguage.googleapis.com/v1/models?key=AIzaSyA1234567890abcdefghijk",
      "conexão postgresql://postgres.abc:senha123@aws-0-sa.pooler.supabase.com:5432/postgres recusada",
      "Authorization: Bearer eyJhbGciOi.eyJzdWIiOiIx.abcDEF123",
      "api_key=gsk_abcdefghijklmnop1234",
      "token 0123456789abcdef0123456789abcdef0123",
    ];
    const out = messages.map(redactSecrets).join("\n");
    expect(out).not.toMatch(/AIza|senha123|pooler|eyJ|gsk_|0123456789abcdef/);
    expect(out).not.toMatch(/https?:|postgres/);
  });

  it("mantém mensagens normais legíveis", () => {
    const text = "IA indisponível: google/gemini-x=rate-limit (HTTP 429)";
    expect(redactSecrets(text)).toBe(text);
  });

  it("remove a chave do Google no formato novo (prefixo curto + ponto)", () => {
    // Chave falsa com o mesmo formato (53 caracteres, ponto na 3ª posição).
    const fake = `AQ.${"Ab8RN6x_-Q".repeat(5)}`;
    expect(fake).toHaveLength(53);
    const out = redactSecrets(`chave inválida: ${fake} (HTTP 400)`);
    expect(out).not.toContain(fake.slice(3, 20));
    expect(out).toContain("[removido]");
  });

  it("não estraga frases comuns com 'key' ou 'token'", () => {
    const text =
      "array including every key in properties; model gemini-3.6-flash; token limit";
    expect(redactSecrets(text)).toBe(text);
  });

  it("ainda redige 'Bearer valor' e 'token valor' com cara de segredo", () => {
    const out = redactSecrets("Bearer abc123def456ghi e token zz9988776655xx");
    expect(out).not.toMatch(/abc123def456ghi|zz9988776655xx/);
  });
});

describe("stripSentText", () => {
  it("remove o prompt inteiro e cada linha dele", () => {
    const prompt = "Classifique o item:\n<<<\nComprar presente da Ana\n>>>";
    expect(stripSentText(`eco: ${prompt}`, [prompt])).toBe("eco: [prompt]");
    expect(
      stripSentText('erro perto de "Comprar presente da Ana" aqui', [prompt]),
    ).toBe('erro perto de "[prompt]" aqui');
  });

  it("ignora linhas curtas para não apagar palavras comuns", () => {
    expect(stripSentText("erro no campo kind", ["kind\n- a"])).toBe(
      "erro no campo kind",
    );
  });
});

describe("safeErrorDetail", () => {
  const prompt = "Item:\n<<<\nPlanejar a viagem secreta para Lisboa\n>>>";

  it("tira prompt, chaves e o valor devolvido pelo modelo", () => {
    const message =
      "Type validation failed: Value: {\"title\":\"Planejar a viagem\"}.\n" +
      "Error message: weight inválido. key=AIzaSyA1234567890abcdefghijk " +
      "gsk_abcdefghijklmnop1234 eco: Planejar a viagem secreta para Lisboa";
    const detail = safeErrorDetail(message, [prompt]);
    expect(detail).not.toMatch(/Lisboa|Planejar|AIza|gsk_/);
    expect(detail).toContain("weight inválido");
    expect(detail).not.toMatch(/\n/);
  });

  it("corta em ERROR_DETAIL_MAX caracteres", () => {
    const detail = safeErrorDetail("x ".repeat(500));
    expect(detail.length).toBeLessThanOrEqual(ERROR_DETAIL_MAX);
    expect(detail.endsWith("…")).toBe(true);
  });
});
