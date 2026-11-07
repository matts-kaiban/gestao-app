// Redação de segredos e do texto do usuário em mensagens que vão para logs e
// relatórios. Funções puras: sem rede, sem disco e sem `server-only` (o script
// de avaliação também usa).

const SECRET_WORD =
  "api[_-]?key|key|token|secret|password|senha|authorization|bearer";

/**
 * Tira de uma mensagem de erro o que parece segredo: endereços (URLs e strings
 * de conexão), chaves conhecidas (inclusive o formato novo do Google, com ponto
 * no início), JWTs, pares `chave=valor` e textos longos sem espaço. Logs e
 * relatórios nunca podem vazar chave.
 */
export function redactSecrets(message: string): string {
  return (
    message
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[url removida]")
      // `key=valor` / `token: valor`: sempre redige o valor.
      .replace(
        new RegExp(`\\b(${SECRET_WORD})\\b\\s*[=:]\\s*[^\\s,;)]+`, "gi"),
        "$1=[removido]",
      )
      // `token valor` / `Bearer valor`: só quando o valor parece segredo (longo e
      // com dígito), para não estragar frases como "every key in properties".
      .replace(
        new RegExp(
          `\\b(${SECRET_WORD})\\b\\s+(?=[^\\s,;)]*\\d)[^\\s,;)]{12,}`,
          "gi",
        ),
        "$1=[removido]",
      )
      .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[removido]")
      .replace(/\b(?:AIza|gsk_|sk-|sb_)[\w-]{8,}/g, "[removido]")
      // Chave do Google no formato novo: prefixo curto, ponto e o resto.
      .replace(/\b[A-Za-z0-9]{1,6}\.[A-Za-z0-9_-]{20,}/g, "[removido]")
      .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[removido]")
  );
}

/** Tamanho máximo do detalhe de erro do provedor no log. */
export const ERROR_DETAIL_MAX = 200;

/** Trechos menores que isso não são procurados (evita apagar palavras comuns). */
const MIN_HIDDEN_FRAGMENT = 6;

/**
 * Remove da mensagem qualquer linha dos textos enviados ao modelo (prompt e
 * instrução de sistema) e o texto inteiro, para o log nunca carregar o que a
 * pessoa escreveu.
 */
export function stripSentText(message: string, sent: string[]): string {
  const fragments = new Set<string>();
  for (const text of sent) {
    const whole = text.trim();
    if (whole.length >= MIN_HIDDEN_FRAGMENT) fragments.add(whole);
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.length >= MIN_HIDDEN_FRAGMENT) fragments.add(trimmed);
    }
  }
  // Os maiores primeiro: uma linha pode conter outra.
  let out = message;
  for (const fragment of [...fragments].sort((a, b) => b.length - a.length))
    out = out.split(fragment).join("[prompt]");
  return out;
}

/**
 * Mensagem curta e segura para o log: sem o valor que o modelo devolveu
 * (`Value: …` dos erros de validação), sem o prompt, sem segredos, numa linha
 * e com no máximo `ERROR_DETAIL_MAX` caracteres.
 */
export function safeErrorDetail(message: string, sent: string[] = []): string {
  const withoutValue = message.replace(
    /Value:[\s\S]*?(?=Error message:|$)/g,
    "Value: [omitido]. ",
  );
  const text = redactSecrets(stripSentText(withoutValue, sent))
    .replace(/\s+/g, " ")
    .trim();
  return text.length > ERROR_DETAIL_MAX
    ? `${text.slice(0, ERROR_DETAIL_MAX - 1)}…`
    : text;
}
