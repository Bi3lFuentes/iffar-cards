import { ultimas } from './fila-questoes.ts';
import { DURACAO_MS, FORMATO, MATERIAS, NOTA_MINIMA, PONTOS, type Letra, type Materia, type Questao, type Resposta, type Simulado } from './tipos.ts';

type Sorte = () => number;

function embaralhar<T>(lista: T[], sorte: Sorte): T[] {
  const r = [...lista];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(sorte() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

/** Sorteia 10 POR + 15 LEG + 25 ESP, com preferência pelas nunca respondidas. */
export function sortear(questoes: Questao[], respostas: Resposta[], sorte: Sorte = Math.random): Questao[] {
  const vistas = ultimas(respostas);
  const escolher = (pool: Questao[], n: number) => {
    const mistura = embaralhar(pool, sorte);
    return [...mistura.filter((q) => !vistas.has(q.id)), ...mistura.filter((q) => vistas.has(q.id))].slice(0, n);
  };
  return MATERIAS.flatMap((mat) => {
    const pool = questoes.filter((q) => q.mat === mat);
    const n = FORMATO[mat].questoes;
    if (pool.length < n) throw new Error(`Faltam questões de ${mat}: são ${n} no simulado e há ${pool.length} liberadas.`);
    return mat === 'POR' ? portugues(pool, n, vistas, sorte, escolher) : escolher(pool, n);
  });
}

/** Como na prova, Português gira em torno de um texto só; se ele não tiver questões bastantes, completa com as sem texto. */
function portugues(pool: Questao[], n: number, vistas: Map<string, unknown>, sorte: Sorte, escolher: (p: Questao[], n: number) => Questao[]): Questao[] {
  const textos = [...new Set(pool.flatMap((q) => q.textoId ?? []))].map((id) => {
    const qs = pool.filter((q) => q.textoId === id);
    return { qs, uteis: Math.min(n, qs.length), novas: qs.filter((q) => !vistas.has(q.id)).length, r: sorte() };
  });
  textos.sort((a, b) => b.uteis - a.uteis || b.novas - a.novas || a.r - b.r);
  // Mantém a ordem do arquivo: as questões sobre o texto seguem o texto.
  const principais = escolher(textos[0]?.qs ?? [], n).sort((a, b) => a.id.localeCompare(b.id));
  const resto = pool.filter((q) => !principais.includes(q));
  const semTexto = escolher(resto.filter((q) => !q.textoId), n - principais.length);
  return [...principais, ...semTexto, ...escolher(resto.filter((q) => q.textoId), n - principais.length - semTexto.length)];
}

export const criarSimulado = (questoes: Questao[], titulo: string, agora: Date): Simulado => ({
  id: crypto.randomUUID(),
  titulo,
  inicio: agora.toISOString(),
  questaoIds: questoes.map((q) => q.id),
  respostas: {},
  marcadas: [],
});

/** Conta pelo relógio, não por um contador: continua certo com o app fechado. */
export const restante = (s: Simulado, agora: Date): number =>
  Math.max(0, new Date(s.inicio).getTime() + DURACAO_MS - agora.getTime());

/** Se o tempo acabou com o app fechado, a entrega vale no fim das 3h30, não na hora em que ele reabriu. */
export const horaDaEntrega = (s: Simulado, agora: Date): Date =>
  new Date(Math.min(agora.getTime(), new Date(s.inicio).getTime() + DURACAO_MS));

export interface Correcao {
  nota: number; // 0 a 100
  acertos: number;
  brancos: number;
  materias: Record<Materia, { acertos: number; total: number; minimo: number; ok: boolean }>;
  aprovado: boolean;
  motivos: string[];
  erradas: string[]; // inclui as em branco, na ordem da prova
}

export function corrigir(s: Simulado, questoes: Map<string, Questao>): Correcao {
  const materias = Object.fromEntries(
    MATERIAS.map((m) => [m, { acertos: 0, total: 0, minimo: FORMATO[m].minimo, ok: false }]),
  ) as Correcao['materias'];
  const erradas: string[] = [];
  let brancos = 0;
  for (const id of s.questaoIds) {
    const q = questoes.get(id);
    if (!q) continue; // questão apagada depois do simulado
    const m = materias[q.mat];
    m.total++;
    if (!s.respostas[id]) brancos++;
    if (s.respostas[id] === q.gab) m.acertos++;
    else erradas.push(id);
  }
  const acertos = MATERIAS.reduce((n, m) => n + materias[m].acertos, 0);
  const nota = acertos * PONTOS;
  const motivos: string[] = [];
  if (nota < NOTA_MINIMA) motivos.push(`menos de ${NOTA_MINIMA} pontos`);
  for (const m of MATERIAS) {
    materias[m].ok = materias[m].acertos >= materias[m].minimo;
    if (!materias[m].ok) motivos.push(`menos de ${materias[m].minimo} acertos em ${m}`);
  }
  return { nota, acertos, brancos, materias, aprovado: motivos.length === 0, motivos, erradas };
}

/** As respostas marcadas entram na estatística; em branco conta na nota, mas não como tentativa. */
export function respostasDoSimulado(s: Simulado, questoes: Map<string, Questao>): Resposta[] {
  const marcadas = s.questaoIds.filter((id) => s.respostas[id] && questoes.has(id));
  const total = (new Date(s.fim!).getTime() - new Date(s.inicio).getTime()) / 1000;
  return marcadas.map((id) => ({
    id: `${s.id}:${id}`, // entregar duas vezes não duplica
    questaoId: id,
    escolha: s.respostas[id] as Letra,
    acertou: s.respostas[id] === questoes.get(id)!.gab,
    em: s.fim!,
    segundos: Math.round(total / marcadas.length), // média: o simulado não mede questão a questão
    simuladoId: s.id,
  }));
}

export function relogio(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${dois(Math.floor((s % 3600) / 60))}:${dois(s % 60)}`;
}
export function duracao(ms: number): string {
  const min = Math.round(ms / 60_000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}
