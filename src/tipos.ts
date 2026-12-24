export type Materia = 'POR' | 'LEG' | 'ESP';
export type Letra = 'A' | 'B' | 'C' | 'D';
export type Nota = 1 | 2 | 3 | 4; // Errei, Difícil, Bom, Fácil

export const MATERIAS: Materia[] = ['POR', 'LEG', 'ESP'];
export const LETRAS: Letra[] = ['A', 'B', 'C', 'D'];

/** Texto-base das questões de Português. */
export interface Texto {
  id: string;
  titulo: string;
  corpo: string; // markdown
}

export interface Questao {
  id: string; // ex.: "s1-q07"
  mat: Materia;
  tema: string;
  enunciado: string; // markdown, pode ter código
  alt: Record<Letra, string>;
  gab: Letra;
  com: string; // comentário da resposta
  fonte: string; // "Simulado 1", "Reserva", "manual"
  textoId?: string;
  editadoEm?: string; // mudou no aparelho: a atualização do conteúdo não sobrescreve
}

/** Cada tentativa. É a base das estatísticas. */
export interface Resposta {
  id: string;
  questaoId: string;
  escolha: Letra | null;
  acertou: boolean;
  em: string; // ISO
  segundos: number;
  simuladoId?: string;
}

export interface Card {
  id: string;
  frente: string;
  verso: string;
  mat: Materia;
  tema: string;
  origem: 'mapa' | 'lei' | 'erro' | 'manual' | 'ia';
  questaoId?: string; // quando nasceu de uma questão errada
  agenda: Agenda; // estado do FSRS, como a biblioteca devolve (datas em ISO)
  vence: string; // cópia de agenda.due, para indexar
  suspenso: boolean;
  ordem: number; // em que ordem os cards novos aparecem
  editadoEm?: string;
}

/** Card do ts-fsrs com as datas em texto, para ir e voltar do JSON sem conversão. */
export interface Agenda {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number; // 0 novo, 1 aprendendo, 2 revisão, 3 reaprendendo
  last_review?: string;
}

/** Histórico do FSRS. `antes` é a agenda anterior e permite desfazer. */
export interface Revisao {
  id: string;
  cardId: string;
  nota: Nota;
  em: string;
  antes: Agenda;
}

export interface Simulado {
  id: string;
  titulo?: string; // "Simulado 2" ou "Sorteado"
  inicio: string; // o cronômetro é sempre calculado a partir daqui
  fim?: string;
  questaoIds: string[];
  respostas: Record<string, Letra | null>;
  marcadas: string[];
}

export interface Ajustes {
  novosPorDia: number;
  questoesPorDia: number;
  /** Fontes que ficam fora do treino até serem liberadas. */
  guardados: string[];
  ultimoBackup?: string;
  inicio?: string; // primeiro uso, para o calendário
  /** Ids apagados no aparelho, para o conteúdo do app não trazê-los de volta. */
  excluidos?: string[];
}

export const AJUSTES_PADRAO: Ajustes = {
  novosPorDia: 20,
  questoesPorDia: 10,
  guardados: ['Simulado 2', 'Simulado 3'],
};

export type CardConteudo = Pick<Card, 'id' | 'frente' | 'verso' | 'mat' | 'tema' | 'origem'> &
  Partial<Pick<Card, 'questaoId' | 'agenda' | 'vence' | 'suspenso' | 'ordem' | 'editadoEm'>>;

/** Um só formato serve para o conteúdo, para cards gerados por IA e para o backup. */
export interface Pacote {
  versao: 1;
  hash?: string;
  textos?: Texto[];
  questoes?: Questao[];
  cards?: CardConteudo[];
  respostas?: Resposta[];
  revisoes?: Revisao[];
  simulados?: Simulado[];
  ajustes?: Partial<Ajustes>;
}

export const PROVA = { ano: 2027, mes: 1, dia: 31 };

/** Formato da prova: questões e mínimo de acertos por matéria, 2 pontos cada, 50 para passar. */
export const FORMATO: Record<Materia, { questoes: number; minimo: number }> = {
  POR: { questoes: 10, minimo: 2 },
  LEG: { questoes: 15, minimo: 2 },
  ESP: { questoes: 25, minimo: 5 },
};
export const PONTOS = 2;
export const NOTA_MINIMA = 50;
export const DURACAO_MS = 3.5 * 3_600_000;
