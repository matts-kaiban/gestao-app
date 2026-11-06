import type { StructureInput } from "@/lib/data/projects";
import type { BreakdownResult } from "./schemas";

/** O que a pessoa mudou na sugestão da IA (base dos hábitos do aprendizado). */
export type EditSummary = {
  removed: string[];
  added: string[];
  renamed: { from: string; to: string }[];
};

type Item = { title: string; key: string };
type StageLike = { name: string; tasks: { title: string }[] };

/** Título para comparar: sem acentos, minúsculo e com espaços simples. */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const items = (stage: StageLike | undefined): Item[] =>
  (stage?.tasks ?? []).map((t) => ({
    title: t.title.trim(),
    key: normalizeTitle(t.title),
  }));

/** Trecho entre tarefas mantidas: o que saiu e o que entrou naquele lugar. */
type Hunk = { removed: Item[]; added: Item[] };

/**
 * Diferença entre duas listas pela maior subsequência comum: as tarefas
 * mantidas servem de âncora, e cada trecho entre âncoras vira um `Hunk`.
 */
function diffLists(a: Item[], b: Item[]): Hunk[] {
  const n = a.length;
  const m = b.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i][j] =
        a[i].key === b[j].key
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);

  const hunks: Hunk[] = [];
  let current: Hunk = { removed: [], added: [] };
  const flush = () => {
    if (current.removed.length || current.added.length) hunks.push(current);
    current = { removed: [], added: [] };
  };
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i].key === b[j].key) {
      flush();
      i++;
      j++;
    } else if (j >= m || (i < n && lcs[i + 1][j] >= lcs[i][j + 1])) {
      current.removed.push(a[i++]);
    } else {
      current.added.push(b[j++]);
    }
  }
  flush();
  return hunks;
}

/**
 * Casa cada etapa final com uma da sugestão: primeiro pelo nome (sem acentos e
 * maiúsculas), depois pela mesma posição, se aquela etapa ainda estiver livre e
 * as duas tiverem alguma tarefa em comum (etapa renomeada). Etapa nova ou
 * removida fica sem par: todas as tarefas dela contam como adicionadas/removidas.
 */
function pairStages(
  output: StageLike[],
  final: StageLike[],
): [StageLike | undefined, StageLike | undefined][] {
  const used = new Set<number>();
  const match = final.map((stage) => {
    const index = output.findIndex(
      (o, i) =>
        !used.has(i) && normalizeTitle(o.name) === normalizeTitle(stage.name),
    );
    if (index >= 0) used.add(index);
    return index;
  });
  const shareTask = (a: StageLike, b: StageLike) => {
    const keys = new Set(items(a).map((i) => i.key));
    return items(b).some((i) => keys.has(i.key));
  };
  final.forEach((stage, f) => {
    if (
      match[f] < 0 &&
      f < output.length &&
      !used.has(f) &&
      shareTask(output[f], stage)
    ) {
      match[f] = f;
      used.add(f);
    }
  });
  const pairs: [StageLike | undefined, StageLike | undefined][] = final.map(
    (stage, f) => [match[f] >= 0 ? output[match[f]] : undefined, stage],
  );
  output.forEach((stage, i) => {
    if (!used.has(i)) pairs.push([stage, undefined]);
  });
  return pairs;
}

/**
 * Compara a sugestão da IA com a estrutura criada, pelos títulos das tarefas
 * (sem diferenciar maiúsculas e acentos):
 * - reordenar ou mover uma tarefa para outra etapa não conta como edição;
 * - uma tarefa trocada por outra no mesmo lugar (entre as mesmas vizinhas
 *   mantidas) é `renamed`; o resto é `removed` ou `added`.
 */
export function diffStructures(
  output: BreakdownResult,
  final: StructureInput,
): EditSummary {
  const hunks = pairStages(output.stages, final.stages).flatMap(([o, f]) =>
    diffLists(items(o), items(f)),
  );

  // Movida entre etapas: saiu de um trecho e entrou em outro com o mesmo título.
  const addedKeys = new Map<string, number>();
  for (const h of hunks)
    for (const item of h.added)
      addedKeys.set(item.key, (addedKeys.get(item.key) ?? 0) + 1);
  const moved = new Map<string, number>();
  for (const h of hunks) {
    h.removed = h.removed.filter((item) => {
      const left = addedKeys.get(item.key) ?? 0;
      if (left === 0) return true;
      addedKeys.set(item.key, left - 1);
      moved.set(item.key, (moved.get(item.key) ?? 0) + 1);
      return false;
    });
  }
  for (const h of hunks) {
    h.added = h.added.filter((item) => {
      const left = moved.get(item.key) ?? 0;
      if (left === 0) return true;
      moved.set(item.key, left - 1);
      return false;
    });
  }

  const summary: EditSummary = { removed: [], added: [], renamed: [] };
  for (const h of hunks) {
    const pairs = Math.min(h.removed.length, h.added.length);
    for (let k = 0; k < pairs; k++)
      summary.renamed.push({ from: h.removed[k].title, to: h.added[k].title });
    summary.removed.push(...h.removed.slice(pairs).map((i) => i.title));
    summary.added.push(...h.added.slice(pairs).map((i) => i.title));
  }
  return summary;
}
