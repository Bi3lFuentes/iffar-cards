import type { Banco } from './banco.ts';
import { gravarAjustes, lerAjustes } from './banco.ts';
import type { Ajustes, Card, Questao, Resposta, Revisao, Simulado, Texto } from './tipos.ts';

/** Tudo em memória: são poucas centenas de itens, e a tela responde sem esperar o banco. */
export interface Estado {
  db: Banco;
  textos: Map<string, Texto>;
  questoes: Questao[];
  porId: Map<string, Questao>;
  cards: Map<string, Card>;
  respostas: Resposta[];
  revisoes: Revisao[];
  simulados: Simulado[]; // do mais antigo para o mais novo
  ajustes: Ajustes;
}

export async function carregar(db: Banco): Promise<Estado> {
  const [textos, questoes, cards, respostas, revisoes, simulados, ajustes] = await Promise.all([
    db.getAll('textos'), db.getAll('questoes'), db.getAll('cards'),
    db.getAllFromIndex('respostas', 'em'), db.getAllFromIndex('revisoes', 'em'), db.getAll('simulados'), lerAjustes(db),
  ]);
  return {
    db, questoes, porId: new Map(questoes.map((q) => [q.id, q])), respostas, revisoes, ajustes,
    simulados: simulados.sort((a, b) => a.inicio.localeCompare(b.inicio)),
    textos: new Map(textos.map((t) => [t.id, t])),
    cards: new Map(cards.map((c) => [c.id, c])),
  };
}

export const questoesLivres = (e: Estado): Questao[] =>
  e.questoes.filter((q) => !e.ajustes.guardados.includes(q.fonte));

export async function salvarCard(e: Estado, c: Card): Promise<void> {
  await e.db.put('cards', c);
  e.cards.set(c.id, c);
}

export async function salvarQuestao(e: Estado, q: Questao): Promise<void> {
  await e.db.put('questoes', q);
  if (!e.porId.has(q.id)) e.questoes.push(q);
  else e.questoes[e.questoes.findIndex((x) => x.id === q.id)] = q;
  e.porId.set(q.id, q);
}

/** As respostas e revisões antigas ficam no histórico; o item some das filas e da estatística. */
export async function excluir(e: Estado, tipo: 'cards' | 'questoes', id: string): Promise<void> {
  await e.db.delete(tipo, id);
  e.ajustes = await gravarAjustes(e.db, { excluidos: [...new Set([...(e.ajustes.excluidos ?? []), id])] });
  if (tipo === 'cards') e.cards.delete(id);
  else {
    e.porId.delete(id);
    e.questoes = e.questoes.filter((q) => q.id !== id);
  }
}

export const nomeFonte = (f: string): string => (f === 'manual' ? 'Criadas ou importadas por mim' : f);
export const simuladoAberto = (e: Estado): Simulado | undefined => e.simulados.find((s) => !s.fim);
