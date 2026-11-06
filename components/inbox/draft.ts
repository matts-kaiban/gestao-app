/** Chave do rascunho local da captura (texto que ainda não foi salvo). */
export const DRAFT_KEY = "captura-rascunho";

// localStorage pode lançar (janela privada, dados bloqueados): nada aqui quebra a captura.

export function readDraft(): string {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeDraft(text: string): void {
  try {
    localStorage.setItem(DRAFT_KEY, text);
  } catch {
    // sem rascunho local: o texto continua no campo
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // nada a limpar
  }
}
