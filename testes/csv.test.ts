import { describe, expect, it } from 'vitest';
import { assunto, todosAssuntos } from '../src/assuntos.ts';
import { csvParaPacote, decodificar, lerImportacao } from '../src/csv.ts';
import { MATERIAS } from '../src/tipos.ts';
import { validarPacote } from '../src/validar.ts';

describe('CSV', () => {
  it('lê com e sem cabeçalho, com BOM e fim de linha do Windows', () => {
    const corpo = 'Prazo da posse?;30 dias, da publicação;LEG;Lei 8.112 – Posse\r\n';
    for (const t of [corpo, `\uFEFFfrente;verso;mat;tema\r\n${corpo}`]) {
      const { pacote, erros } = csvParaPacote(t);
      expect(erros).toEqual([]);
      expect(pacote.cards).toMatchObject([{ frente: 'Prazo da posse?', verso: '30 dias, da publicação', mat: 'LEG', tema: 'Lei 8.112 – Posse' }]);
      expect(() => validarPacote(pacote)).not.toThrow();
    }
  });

  it('respeita aspas, ponto e vírgula e quebra de linha dentro do campo', () => {
    const { pacote, erros } = csvParaPacote('"O que é ""alias""; explique";"linha 1\nlinha 2";ESP;Python;;\nB;b;por;Crase');
    expect(erros).toEqual([]);
    expect(pacote.cards!.map((c) => [c.frente, c.verso, c.mat])).toEqual([['O que é "alias"; explique', 'linha 1\nlinha 2', 'ESP'], ['B', 'b', 'POR']]);
  });

  it('aceita o que a planilha cola (tabulação) e o nome da matéria por extenso', () => {
    expect(csvParaPacote('F\tV; com ponto e vírgula\tLegislação\tLDB').pacote.cards).toMatchObject([{ verso: 'V; com ponto e vírgula', mat: 'LEG' }]);
  });

  it('aponta a linha com problema e aproveita as outras', () => {
    const { pacote, erros } = csvParaPacote('frente;verso;mat;tema\nA;a;LEG;X\n;b;LEG;X\nC;c;XYZ;X\n\nD;d;LEG;X;sobra\nE;e;ESP');
    expect(erros).toEqual([
      'Linha 3: falta a frente.',
      'Linha 4: a matéria precisa ser POR, LEG ou ESP.',
      'Linha 6: tem 5 colunas. Ponha entre aspas o texto que tem ponto e vírgula.',
    ]);
    expect(pacote.cards!.map((c) => c.frente)).toEqual(['A', 'E']);
  });

  it('a mesma frente gera o mesmo id', () => {
    const id = (t: string) => csvParaPacote(t).pacote.cards![0]!.id;
    expect(id('Prazo?;30;LEG;X')).toBe(id('prazo? ;15;LEG;Y'));
    expect(id('Prazo?;30;LEG;X')).not.toBe(id('Prazo?;30;ESP;X'));
  });

  it('entende arquivo do Excel em Windows-1252', () => {
    expect(decodificar(new Uint8Array([0x50, 0x72, 0x61, 0x7a, 0x6f, 0x20, 0xe9]).buffer)).toBe('Prazo é');
    expect(decodificar(new TextEncoder().encode('Prazo é').buffer as ArrayBuffer)).toBe('Prazo é');
  });
});

describe('importação', () => {
  it('reconhece JSON do chat, em bloco de código ou só a lista', () => {
    const c = { id: 'a', frente: 'f', verso: 'v', mat: 'LEG', tema: 't', origem: 'ia' };
    expect(lerImportacao('```json\n' + JSON.stringify({ versao: 1, cards: [c] }) + '\n```').pacote.cards).toEqual([c]);
    expect(lerImportacao(JSON.stringify([c])).pacote).toEqual({ versao: 1, cards: [c] });
    expect(() => lerImportacao('{"versao":1,"cards":[')).toThrow(/incompleto/);
    expect(() => lerImportacao('  ')).toThrow(/nada para importar/);
  });
});

it('o nome de cada assunto serve como tema dele mesmo', () => {
  for (const m of MATERIAS) for (const a of todosAssuntos(m)) expect(assunto(m, a)).toBe(a);
});
