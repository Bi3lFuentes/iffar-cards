import { assunto } from './assuntos.ts';
import type { Materia, Questao, Resposta } from './tipos.ts';

export const MINIMO_RESPOSTAS = 3;

export interface Taxa { certas: number; total: number }
export interface LinhaAssunto extends Taxa { mat: Materia; assunto: string; temas: (Taxa & { tema: string })[] }

export const porcento = (t: Taxa): number => (t.total ? Math.round((100 * t.certas) / t.total) : 0);
const piorPrimeiro = (a: Taxa, b: Taxa) => a.certas / a.total - b.certas / b.total || b.total - a.total;

function somar<K>(mapa: Map<K, Taxa>, chave: K, acertou: boolean): void {
  const t = mapa.get(chave) ?? { certas: 0, total: 0 };
  t.total++;
  if (acertou) t.certas++;
  mapa.set(chave, t);
}

export interface Resumo {
  materias: Map<Materia, Taxa>;
  /** Do pior para o melhor, só com respostas suficientes. */
  ranking: LinhaAssunto[];
  poucas: LinhaAssunto[];
}

/** Conta todas as tentativas. Resposta de questão apagada fica fora. */
export function resumir(questoes: Questao[], respostas: Resposta[]): Resumo {
  const porId = new Map(questoes.map((q) => [q.id, q]));
  const materias = new Map<Materia, Taxa>();
  const temas = new Map<string, Taxa>(); // "MAT|tema"
  for (const r of respostas) {
    const q = porId.get(r.questaoId);
    if (!q) continue;
    somar(materias, q.mat, r.acertou);
    somar(temas, `${q.mat}|${q.tema}`, r.acertou);
  }
  const linhas = new Map<string, LinhaAssunto>();
  for (const [chave, taxa] of temas) {
    const mat = chave.slice(0, 3) as Materia;
    const tema = chave.slice(4);
    const nome = assunto(mat, tema);
    const l = linhas.get(`${mat}|${nome}`) ?? { mat, assunto: nome, certas: 0, total: 0, temas: [] };
    l.certas += taxa.certas;
    l.total += taxa.total;
    l.temas.push({ tema, ...taxa });
    linhas.set(`${mat}|${nome}`, l);
  }
  const todas = [...linhas.values()];
  for (const l of todas) l.temas.sort(piorPrimeiro);
  return {
    materias,
    ranking: todas.filter((l) => l.total >= MINIMO_RESPOSTAS).sort(piorPrimeiro),
    poucas: todas.filter((l) => l.total < MINIMO_RESPOSTAS).sort((a, b) => b.total - a.total),
  };
}
