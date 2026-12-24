import type { Materia } from './tipos.ts';

export const NOME_MATERIA: Record<Materia, string> = {
  POR: 'Língua Portuguesa',
  LEG: 'Legislação',
  ESP: 'Específicas',
};

/**
 * Quase todo tema aparece em uma questão só, então filtrar por tema traria uma questão de cada vez.
 * O assunto junta os temas nos blocos do edital. A primeira regra que casa vale.
 */
const REGRAS: Record<Materia, [RegExp, string][]> = {
  LEG: [
    [/^CF/, 'Constituição Federal'],
    [/^Lei 8\.112/, 'Lei 8.112 (servidores)'],
    [/^Lei 9\.784/, 'Lei 9.784 (processo administrativo)'],
    [/^Lei 8\.429/, 'Lei 8.429 (improbidade)'],
    [/^Decreto 1\.171/, 'Decreto 1.171 (ética)'],
    [/^Lei 11\.892/, 'Lei 11.892 (Institutos Federais)'],
    [/^Lei 11\.091/, 'Lei 11.091 (carreira)'],
    [/^Lei 14\.540/, 'Lei 14.540 (assédio)'],
    [/^LDB/, 'LDB'],
    [/IFFar/, 'Regimento e PDI do IFFar'],
  ],
  ESP: [
    [/^SOLID|^POO|^Padrões|herança|dataclass|métodos especiais/, 'POO e padrões de projeto'],
    [/^Python/, 'Python'],
    [/^Estruturas|^Algoritmos|^Ordenação|^Busca/, 'Estruturas de dados e algoritmos'],
    [/SQL|ORM|ER$|Normalização/, 'Banco de dados'],
    [/Segurança|OWASP|OAuth|JWT|Criptografia|^LGPD/, 'Segurança'],
    [/^Git( |$)|UML|Testes|Scrum|Kanban|Requisitos/, 'Engenharia de software'],
    [/Docker|Linux|Shell|Nginx|CI\/CD|Monitoramento/, 'Implantação'],
    [/HTTP|REST|GraphQL|Django|Flask|FastAPI|Pydantic|Front-end|Web/, 'Web e APIs'],
  ],
  POR: [
    [/Interpretação|coesão|Conectivos|Reescrita|Semântica|Figura/, 'Interpretação e coesão'],
    [/Crase/, 'Crase'],
    [/Regência|regência/, 'Regência'],
    [/Concordância/, 'Concordância'],
    [/Pontuação/, 'Pontuação'],
    [/Ortografia/, 'Ortografia e acentuação'],
    [/Class|Morfologia|Sintaxe|pronominal/, 'Morfologia e sintaxe'],
  ],
};

/** Item criado no app usa o próprio nome do assunto como tema, por isso o nome exato vem antes das regras. */
export const assunto = (mat: Materia, tema: string): string =>
  REGRAS[mat].find(([, nome]) => nome === tema)?.[1] ?? REGRAS[mat].find(([regra]) => regra.test(tema))?.[1] ?? 'Outros';

export const todosAssuntos = (mat: Materia): string[] => REGRAS[mat].map(([, nome]) => nome);

export function assuntosDe(itens: { mat: Materia; tema: string }[], mat: Materia): string[] {
  const usados = new Set(itens.filter((i) => i.mat === mat).map((i) => assunto(mat, i.tema)));
  return [...new Set([...REGRAS[mat].map(([, nome]) => nome), 'Outros'])].filter((n) => usados.has(n));
}
