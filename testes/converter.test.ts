import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { assunto } from '../src/assuntos.ts';
import { converterSimulado, intercalar, prefixo } from '../src/converter.ts';
import type { Materia, Pacote } from '../src/tipos.ts';
import { validarPacote } from '../src/validar.ts';

const pasta = join(import.meta.dirname, '..', 'conteudo');
const q = (mat: Materia, extra = {}) => ({
  mat, tema: 'T', enunciado: 'E', alt: { A: 'a', B: 'b', C: 'c', D: 'd' }, gab: 'A' as const, com: 'C', ...extra,
});

describe('conversor', () => {
  it('cria ids estáveis a partir do arquivo e da posição', () => {
    expect(prefixo('simulado1.yaml')).toBe('s1');
    expect(prefixo('reserva.yaml')).toBe('r');
    expect(prefixo('Prova IFRS 2022.yml')).toBe('prova-ifrs-2022');
    const { questoes } = converterSimulado('simulado1.yaml', { titulo: 'Simulado 1', questoes: Array.from({ length: 7 }, () => q('LEG')) });
    expect(questoes[6]!.id).toBe('s1-q07');
  });

  it('liga o texto-base só às questões de Português, e funciona sem texto', () => {
    const r = converterSimulado('simulado1.yaml', { texto_titulo: 'T', texto: 'corpo', questoes: [q('POR'), q('LEG')] });
    expect(r.questoes.map((x) => x.textoId)).toEqual(['s1', undefined]);
    const s = converterSimulado('reserva.yaml', { questoes: [q('POR')] });
    expect(s.textos).toEqual([]);
    expect(s.questoes[0]).toMatchObject({ id: 'r-q01', fonte: 'Reserva' });
    expect(s.questoes[0]!.textoId).toBeUndefined();
  });

  it('trata alternativa numérica do YAML como texto', () => {
    const { questoes } = converterSimulado('reserva.yaml', { questoes: [q('ESP', { alt: { A: 8, B: 9, C: 0, D: 1 } })] });
    expect(questoes[0]!.alt.C).toBe('0');
  });

  it('intercala as matérias sem mudar a ordem interna', () => {
    const lista = [...Array(4)].map((_, i) => ({ mat: 'LEG' as Materia, i })).concat([...Array(2)].map((_, i) => ({ mat: 'ESP' as Materia, i })));
    const r = intercalar(lista);
    expect(r.filter((x) => x.mat === 'LEG').map((x) => x.i)).toEqual([0, 1, 2, 3]);
    expect(r.slice(0, 3).map((x) => x.mat)).toContain('ESP');
  });
});

describe('conteúdo do repositório', () => {
  const simulados = readdirSync(pasta).filter((a) => /^simulado\d+\.yaml$/.test(a));
  it.each(simulados)('%s tem 10 POR, 15 LEG e 25 ESP, todas válidas', (arquivo) => {
    const r = converterSimulado(arquivo, parse(readFileSync(join(pasta, arquivo), 'utf8')));
    const conta = (m: Materia) => r.questoes.filter((x) => x.mat === m).length;
    expect([conta('POR'), conta('LEG'), conta('ESP')]).toEqual([10, 15, 25]);
    expect(() => validarPacote({ versao: 1, ...r })).not.toThrow();
    for (const x of r.questoes) expect(assunto(x.mat, x.tema), x.tema).not.toBe('Outros');
  });

  it('cards são válidos, sem frente repetida, e todo card de lei cita a norma', () => {
    const cards = readdirSync(pasta).filter((a) => a.endsWith('.json'))
      .flatMap((a) => (validarPacote(JSON.parse(readFileSync(join(pasta, a), 'utf8'))) as Pacote).cards!);
    expect(new Set(cards.map((c) => c.frente)).size).toBe(cards.length);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    for (const c of cards) expect(assunto(c.mat, c.tema), c.tema).not.toBe('Outros');
    const semNorma = cards.filter((c) => c.origem === 'lei' && !/art|inciso|Lei \d/.test(c.verso));
    expect(semNorma.map((c) => c.id)).toEqual([]);
  });
});
