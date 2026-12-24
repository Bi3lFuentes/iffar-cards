import { MATERIAS, type CardConteudo, type Materia, type Pacote } from './tipos.ts';

/** Linhas de um CSV com aspas, quebras dentro das aspas e "" como aspas literais. */
export function lerCsv(texto: string, sep: string): { campos: string[]; linha: number }[] {
  const saida: { campos: string[]; linha: number }[] = [];
  let campos: string[] = [];
  let campo = '';
  let aspas = false;
  let linha = 1;
  let inicio = 1;
  const fechar = () => {
    campos.push(campo);
    if (campos.some((c) => c.trim())) saida.push({ campos: campos.map((c) => c.trim()), linha: inicio });
    campos = [];
    campo = '';
  };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (c === '\n') linha++;
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"' && campo.trim() === '') { aspas = true; campo = ''; }
    else if (c === sep) { campos.push(campo); campo = ''; }
    else if (c === '\n') { fechar(); inicio = linha; }
    else if (c !== '\r') campo += c;
  }
  fechar();
  return saida;
}

/** Id tirado do texto: importar a mesma planilha de novo atualiza em vez de duplicar. */
export function idDoTexto(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const ch of s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()) {
    const c = ch.codePointAt(0)!;
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

const NOMES: Record<string, Materia> = { portugues: 'POR', 'lingua portuguesa': 'POR', legislacao: 'LEG', especificas: 'ESP', 'conhecimentos especificos': 'ESP' };
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export interface LeituraCsv { pacote: Pacote; erros: string[] }

/** Colunas frente;verso;mat;tema, com ou sem cabeçalho. Aceita tabulação, que é como a planilha cola. */
export function csvParaPacote(bruto: string): LeituraCsv {
  const texto = bruto.replace(/^\uFEFF/, '');
  const primeira = texto.split('\n', 1)[0] ?? '';
  const conta = (s: string) => primeira.split(s).length;
  const sep = conta('\t') > conta(';') ? '\t' : ';';
  const linhas = lerCsv(texto, sep);
  if (linhas[0] && semAcento(linhas[0].campos[0] ?? '') === 'frente') linhas.shift();

  const cards = new Map<string, CardConteudo>();
  const erros: string[] = [];
  for (const { campos, linha } of linhas) {
    const [frente = '', verso = '', materia = '', tema = ''] = campos;
    while (campos.length > 4 && !campos.at(-1)) campos.pop(); // a planilha deixa ";" sobrando no fim
    const mat = MATERIAS.find((m) => m === materia.toUpperCase()) ?? NOMES[semAcento(materia)];
    if (campos.length > 4) erros.push(`Linha ${linha}: tem ${campos.length} colunas. Ponha entre aspas o texto que tem ponto e vírgula.`);
    else if (!frente || !verso) erros.push(`Linha ${linha}: falta ${frente ? 'o verso' : 'a frente'}.`);
    else if (!mat) erros.push(`Linha ${linha}: a matéria precisa ser POR, LEG ou ESP.`);
    else {
      const id = `csv-${idDoTexto(`${mat}|${frente}`)}`;
      cards.set(id, { id, frente, verso, mat, tema: tema || 'Outros', origem: 'manual' });
    }
  }
  if (!cards.size && !erros.length) erros.push('Não achei nenhuma linha com cards.');
  return { pacote: { versao: 1, cards: [...cards.values()] }, erros };
}

/** O Excel em português costuma salvar em Windows-1252; sem isto, "prazo é" viraria "prazo �". */
export function decodificar(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Decide sozinho entre JSON (cards, conteúdo ou backup) e CSV. */
export function lerImportacao(texto: string): LeituraCsv {
  const limpo = texto.trim().replace(/^```\w*\s*|\s*```$/g, '');
  if (!limpo) throw new Error('Não há nada para importar.');
  if (!/^[[{]/.test(limpo)) return csvParaPacote(limpo);
  try {
    const dados: unknown = JSON.parse(limpo);
    // O chat às vezes devolve só a lista de cards.
    return { pacote: (Array.isArray(dados) ? { versao: 1, cards: dados } : dados) as Pacote, erros: [] };
  } catch {
    throw new Error('Esse JSON está incompleto ou tem um erro de escrita. Copie a resposta inteira do chat.');
  }
}
