import { agendaNova } from './agenda.ts';
import { somarDias } from './datas.ts';
import { LETRAS, type Card, type Questao } from './tipos.ts';

export const idCardErro = (questaoId: string): string => `erro-${questaoId}`;

/** Sem ver as alternativas, estes enunciados não têm resposta. "Qual é a saída?" tem. */
const PRECISA_ALTERNATIVAS = /alternativa|corret|incorret|exceto|ordem|lacuna|assertiva|afirma(ções|tivas)|relacione/i;

/** Frente com a pergunta, verso com a resposta e o comentário. Entra na fila de amanhã, antes dos outros novos. */
export function cardDoErro(q: Questao, cards: Iterable<Card>, agora: Date): Card {
  const alternativas = LETRAS.map((l) => `**${l})** ${q.alt[l]}`).join('\n\n');
  const agenda = agendaNova(somarDias(agora, 1));
  return {
    id: idCardErro(q.id),
    frente: PRECISA_ALTERNATIVAS.test(q.enunciado) ? `${q.enunciado}\n\n${alternativas}` : q.enunciado,
    verso: `**${q.gab})** ${q.alt[q.gab]}\n\n${q.com}`.trim(),
    mat: q.mat,
    tema: q.tema,
    origem: 'erro',
    questaoId: q.id,
    agenda,
    vence: agenda.due,
    suspenso: false,
    ordem: Math.min(0, ...[...cards].map((c) => c.ordem)) - 1,
  };
}
