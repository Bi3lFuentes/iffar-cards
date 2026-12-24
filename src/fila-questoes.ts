import { assunto } from './assuntos.ts';
import { intercalar } from './converter.ts';
import { diaLocal } from './datas.ts';
import { resumir } from './estatisticas.ts';
import type { Questao, Resposta } from './tipos.ts';

export function ultimas(respostas: Resposta[]): Map<string, Resposta> {
  const m = new Map<string, Resposta>();
  for (const r of respostas) {
    const atual = m.get(r.questaoId);
    if (!atual || r.em > atual.em) m.set(r.questaoId, r);
  }
  return m;
}

/** Assuntos com menos de 70% de acerto, do pior para o melhor. */
const FRACO = 0.7;

/**
 * As questões do dia, em dez: até 3 erros de dias anteriores, até 4 inéditas dos 3 assuntos mais fracos,
 * e o resto inéditas misturadas por matéria. Sem inéditas, voltam as erradas e depois as vistas há mais tempo.
 * Nada repete no mesmo dia.
 */
export function filaQuestoes(questoes: Questao[], respostas: Resposta[], quantas: number, agora: Date): Questao[] {
  if (quantas <= 0) return [];
  const ult = ultimas(respostas);
  const hoje = diaLocal(agora);
  const antes = questoes.filter((q) => ult.has(q.id) && diaLocal(ult.get(q.id)!.em) < hoje);
  const porData = (a: Questao, b: Questao) => ult.get(a.id)!.em.localeCompare(ult.get(b.id)!.em);
  const erradas = antes.filter((q) => !ult.get(q.id)!.acertou).sort(porData);
  const certas = antes.filter((q) => ult.get(q.id)!.acertou).sort(porData);
  const novas = intercalar(questoes.filter((q) => !ult.has(q.id)));

  const fracos = resumir(questoes, respostas).ranking.filter((l) => l.certas / l.total < FRACO).slice(0, 3);
  const grupos = fracos.map((l) => novas.filter((q) => q.mat === l.mat && assunto(q.mat, q.tema) === l.assunto));
  const reforco: Questao[] = [];
  for (let i = 0; grupos.some((g) => g[i]); i++) for (const g of grupos) if (g[i]) reforco.push(g[i]!);

  const cotaErros = Math.ceil(quantas * 0.3);
  const cotaFracos = Math.ceil(quantas * 0.4);
  const ordem = [...erradas.slice(0, cotaErros), ...reforco.slice(0, cotaFracos), ...novas, ...erradas.slice(cotaErros), ...certas];
  return [...new Set(ordem)].slice(0, quantas);
}
