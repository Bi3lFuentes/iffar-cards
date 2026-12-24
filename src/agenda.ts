import { createEmptyCard, fsrs, type Card as CardFsrs, type Grade } from 'ts-fsrs';
import { diaLocal, diasAteProva } from './datas.ts';
import type { Agenda, Card, Nota, Revisao } from './tipos.ts';

const NOVO = 0;
const REVISAO = 2;
const ADIANTAR_MS = 20 * 60_000;

/**
 * Antes da prova, nenhum card fica fora por mais que metade do tempo que falta:
 * assim todo card volta pelo menos uma vez antes do dia 31/01.
 */
export function intervaloMaximo(agora: Date): number {
  const dias = diasAteProva(agora);
  return dias > 0 ? Math.max(1, Math.ceil(dias / 2)) : 36_500;
}

const motor = (agora: Date) => fsrs({ request_retention: 0.9, maximum_interval: intervaloMaximo(agora) });

const guardar = (c: CardFsrs): Agenda => JSON.parse(JSON.stringify(c)) as Agenda;

/** O FSRS garante "Fácil" ao menos um dia depois de "Bom", mesmo além do teto. Aqui o teto é para valer. */
function limitar(c: CardFsrs, agora: Date): CardFsrs {
  const max = intervaloMaximo(agora);
  if (c.scheduled_days <= max) return c;
  return { ...c, scheduled_days: max, due: new Date(agora.getTime() + max * 86_400_000) };
}

export const agendaNova = (agora: Date): Agenda => guardar(createEmptyCard(agora));

export function revisar(card: Card, nota: Nota, agora: Date): { card: Card; revisao: Revisao } {
  const { card: proxima } = motor(agora).next(card.agenda, agora, nota as Grade);
  const agenda = guardar(limitar(proxima, agora));
  return {
    card: { ...card, agenda, vence: agenda.due },
    revisao: { id: crypto.randomUUID(), cardId: card.id, nota, em: agora.toISOString(), antes: card.agenda },
  };
}

export const desfazer = (card: Card, revisao: Revisao): Card => ({
  ...card,
  agenda: revisao.antes,
  vence: revisao.antes.due,
});

/** Quando cada nota traria o card de volta, para mostrar nos botões. */
export function previsao(card: Card, agora: Date): Record<Nota, string> {
  const r = motor(agora).repeat(card.agenda, agora);
  const rotulo = (n: Nota) => prazo(limitar(r[n as Grade].card, agora).due, agora);
  return { 1: rotulo(1), 2: rotulo(2), 3: rotulo(3), 4: rotulo(4) };
}

function prazo(quando: Date, agora: Date): string {
  const min = Math.max(1, Math.round((quando.getTime() - agora.getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  if (min < 60 * 20) return `${Math.round(min / 60)} h`;
  const dias = Math.max(1, Math.round(min / 1440));
  return dias === 1 ? '1 dia' : `${dias} dias`;
}

export const ehNovo = (c: Card): boolean => c.agenda.state === NOVO;

/** Card em revisão vence no dia inteiro, não na hora exata; card em aprendizado respeita os minutos. */
export function venceu(c: Card, agora: Date): boolean {
  if (c.suspenso || ehNovo(c)) return false;
  return c.agenda.state === REVISAO ? diaLocal(c.vence) <= diaLocal(agora) : new Date(c.vence) <= agora;
}

export interface FilaCards {
  vencidos: Card[];
  novos: Card[];
  /** Em aprendizado, voltam em minutos. */
  aguardando: Card[];
}

/**
 * `filtro` restringe a um assunto; o limite de novos vale para o dia inteiro.
 * Card de erro fura a fila e não conta no limite: é o que mais vale revisar.
 */
export function filaCards(
  cards: Card[],
  revisoes: Revisao[],
  novosPorDia: number,
  agora: Date,
  filtro: (c: Card) => boolean = () => true,
): FilaCards {
  const hoje = diaLocal(agora);
  const deErro = new Set(cards.filter((c) => c.origem === 'erro').map((c) => c.id));
  const novosHoje = new Set(
    revisoes.filter((r) => r.antes.state === NOVO && diaLocal(r.em) === hoje && !deErro.has(r.cardId)).map((r) => r.cardId),
  ).size;
  const ativos = cards.filter((c) => !c.suspenso && filtro(c));
  // Card novo pode ter data futura: o criado a partir de um erro só entra na fila de amanhã.
  const novos = ativos.filter((c) => ehNovo(c) && diaLocal(c.vence) <= hoje).sort((a, b) => a.ordem - b.ordem);
  const porVencimento = (a: Card, b: Card) => a.vence.localeCompare(b.vence);
  return {
    vencidos: ativos.filter((c) => venceu(c, agora)).sort(porVencimento),
    novos: [
      ...novos.filter((c) => c.origem === 'erro'),
      ...novos.filter((c) => c.origem !== 'erro').slice(0, Math.max(0, novosPorDia - novosHoje)),
    ],
    aguardando: ativos
      .filter((c) => !ehNovo(c) && c.agenda.state !== REVISAO && new Date(c.vence) > agora)
      .sort(porVencimento),
  };
}

/** Vencidos, depois novos, e por fim adianta os que voltariam em até 20 minutos para a fila zerar. */
export function proximoCard(f: FilaCards, agora: Date): Card | undefined {
  const adiantavel = f.aguardando.find((c) => new Date(c.vence).getTime() - agora.getTime() <= ADIANTAR_MS);
  return f.vencidos[0] ?? f.novos[0] ?? adiantavel;
}
