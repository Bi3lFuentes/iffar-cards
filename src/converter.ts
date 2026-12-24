import type { CardConteudo, Materia, Questao, Texto } from './tipos.ts';

interface YamlSimulado {
  titulo?: string;
  texto_titulo?: string;
  texto?: string;
  questoes: Omit<Questao, 'id' | 'fonte' | 'textoId'>[];
}

/** "simulado1.yaml" → "s1"; "reserva.yaml" → "r"; outros nomes viram o próprio prefixo. */
export function prefixo(arquivo: string): string {
  const nome = arquivo.replace(/\.ya?ml$/i, '').toLowerCase();
  const sim = /^simulado[-_ ]?(\d+)$/.exec(nome);
  if (sim) return `s${sim[1]}`;
  if (nome === 'reserva') return 'r';
  return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
}

/** O id vem da posição no arquivo: acrescente questões no fim, para não trocar o histórico de lugar. */
export function converterSimulado(arquivo: string, y: YamlSimulado): { textos: Texto[]; questoes: Questao[] } {
  if (!Array.isArray(y?.questoes)) throw new Error(`${arquivo}: falta a lista "questoes".`);
  const pre = prefixo(arquivo);
  const temTexto = Boolean(y.texto?.trim());
  const textos: Texto[] = temTexto ? [{ id: pre, titulo: y.texto_titulo ?? 'Texto', corpo: y.texto!.trim() }] : [];
  const questoes = y.questoes.map((q, i): Questao => ({
    id: `${pre}-q${String(i + 1).padStart(2, '0')}`,
    mat: q.mat,
    tema: q.tema,
    enunciado: q.enunciado,
    // YAML lê "A: 8" como número; o app sempre trabalha com texto.
    alt: { A: String(q.alt?.A ?? ''), B: String(q.alt?.B ?? ''), C: String(q.alt?.C ?? ''), D: String(q.alt?.D ?? '') },
    gab: q.gab,
    com: q.com,
    fonte: y.titulo ?? (pre === 'r' ? 'Reserva' : arquivo),
    ...(temTexto && q.mat === 'POR' ? { textoId: pre } : {}),
  }));
  return { textos, questoes };
}

/** Mistura as matérias na proporção de cada uma, mantendo a ordem interna, para o dia não ser de um assunto só. */
export function intercalar<T extends { mat: Materia }>(itens: T[]): T[] {
  const porMateria = new Map<Materia, T[]>();
  for (const i of itens) porMateria.set(i.mat, [...(porMateria.get(i.mat) ?? []), i]);
  return [...porMateria.values()]
    .flatMap((lista) => lista.map((item, i) => ({ item, pos: (i + 0.5) / lista.length })))
    .sort((a, b) => a.pos - b.pos)
    .map(({ item }) => item);
}

export const ordenarCards = (cards: CardConteudo[]): CardConteudo[] =>
  intercalar(cards).map((c, i) => ({ ...c, ordem: i }));
