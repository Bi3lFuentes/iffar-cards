import { LETRAS, MATERIAS, type Pacote } from './tipos.ts';

const ORIGENS = ['mapa', 'lei', 'erro', 'manual', 'ia'];
const COLECOES = ['textos', 'questoes', 'cards', 'respostas', 'revisoes', 'simulados'] as const;

const texto = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const data = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** Lança um erro que diz qual item está errado; nada é gravado se um item falhar. */
export function validarPacote(entrada: unknown): Pacote {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) {
    throw new Error('O arquivo não é um pacote do app: esperava um objeto JSON.');
  }
  const p = entrada as Record<string, unknown>;
  if (p.versao !== 1) throw new Error(`Versão não reconhecida: ${String(p.versao)}. Esperava "versao": 1.`);

  for (const nome of COLECOES) {
    const lista = p[nome];
    if (lista === undefined) continue;
    if (!Array.isArray(lista)) throw new Error(`"${nome}" deveria ser uma lista.`);
    const vistos = new Set<string>();
    lista.forEach((bruto: unknown, i) => {
      const item = (bruto ?? {}) as Record<string, any>;
      const onde = `${nome}[${i}]${texto(item.id) ? ` (${item.id})` : ''}`;
      const exige = (ok: boolean, o_que: string) => {
        if (!ok) throw new Error(`${onde}: ${o_que}.`);
      };
      exige(texto(item.id), 'falta o id');
      exige(!vistos.has(item.id), 'id repetido');
      vistos.add(item.id);

      if (nome === 'textos') exige(texto(item.corpo), 'falta o corpo do texto');
      if (nome === 'questoes' || nome === 'cards') {
        exige(MATERIAS.includes(item.mat), 'mat precisa ser POR, LEG ou ESP');
        exige(texto(item.tema), 'falta o tema');
      }
      if (nome === 'questoes') {
        exige(texto(item.enunciado), 'falta o enunciado');
        exige(LETRAS.every((l) => texto(item.alt?.[l])), 'precisa das alternativas A, B, C e D');
        exige(LETRAS.includes(item.gab), 'gab precisa ser A, B, C ou D');
        exige(typeof item.com === 'string', 'falta o comentário (com)');
      }
      if (nome === 'cards') {
        exige(texto(item.frente), 'falta a frente');
        exige(texto(item.verso), 'falta o verso');
        exige(ORIGENS.includes(item.origem), `origem precisa ser uma destas: ${ORIGENS.join(', ')}`);
        if (item.agenda !== undefined) exige(data(item.agenda?.due), 'agenda sem data de vencimento');
      }
      if (nome === 'respostas') exige(texto(item.questaoId) && data(item.em), 'resposta incompleta');
      if (nome === 'revisoes') exige(texto(item.cardId) && data(item.em) && data(item.antes?.due), 'revisão incompleta');
      if (nome === 'simulados') exige(Array.isArray(item.questaoIds) && data(item.inicio), 'simulado incompleto');
    });
  }
  return p as unknown as Pacote;
}
