import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { filaCards, proximoCard, revisar } from '../src/agenda.ts';
import { cardDoErro } from '../src/card-erro.ts';
import { converterSimulado } from '../src/converter.ts';
import { resumir } from '../src/estatisticas.ts';
import { filaQuestoes } from '../src/fila-questoes.ts';
import { corrigir, criarSimulado, duracao, horaDaEntrega, relogio, respostasDoSimulado, restante, sortear } from '../src/simulado.ts';
import { DURACAO_MS, LETRAS, type Letra, type Questao, type Resposta } from '../src/tipos.ts';

const pasta = join(import.meta.dirname, '..', 'conteudo');
const todas = readdirSync(pasta).filter((a) => /^simulado\d/.test(a)).sort()
  .flatMap((a) => converterSimulado(a, parse(readFileSync(join(pasta, a), 'utf8'))).questoes);
const mapa = new Map(todas.map((q) => [q.id, q]));
const t0 = new Date(2027, 0, 16, 8);
const mais = (ms: number) => new Date(t0.getTime() + ms);
const resp = (q: Questao, acertou: boolean, em = t0): Resposta => ({ id: q.id + em.getTime(), questaoId: q.id, acertou, escolha: 'A', em: em.toISOString(), segundos: 1 });
const outra = (l: Letra): Letra => LETRAS.find((x) => x !== l)!;

describe('sorteio', () => {
  it('traz 10 POR, 15 LEG e 25 ESP, nessa ordem, sem repetir, com um texto só', () => {
    for (let i = 0; i < 200; i++) {
      const s = sortear(todas, []);
      expect(s.map((q) => q.mat).join('')).toBe('POR'.repeat(10) + 'LEG'.repeat(15) + 'ESP'.repeat(25));
      expect(new Set(s.map((q) => q.id)).size).toBe(50);
      expect(new Set(s.slice(0, 10).map((q) => q.textoId)).size).toBe(1);
    }
  });

  it('prefere as nunca respondidas', () => {
    const vistas = todas.filter((q) => q.id.startsWith('s1-')).map((q) => resp(q, true));
    expect(sortear(todas, vistas).some((q) => q.id.startsWith('s1-'))).toBe(false);
  });

  it('completa Português com questões sem texto quando o texto tem poucas', () => {
    const semTexto = todas.filter((q) => q.id.startsWith('s2-') && q.mat === 'POR').map((q) => ({ ...q, textoId: undefined }) as Questao);
    const curtas = todas.filter((q) => q.id.startsWith('s1-') && (q.mat !== 'POR' || q.id <= 's1-q06'));
    const p = sortear([...curtas, ...semTexto], []).filter((q) => q.mat === 'POR');
    expect(p.filter((q) => q.textoId === 's1')).toHaveLength(6);
    expect(p).toHaveLength(10);
  });

  it('avisa quando não há questões bastantes', () => {
    expect(() => sortear(todas.filter((q) => q.mat !== 'LEG'), [])).toThrow(/Faltam questões de LEG/);
  });
});

describe('correção', () => {
  const s1 = todas.filter((q) => q.id.startsWith('s1-'));
  const feito = (certas: { POR: number; LEG: number; ESP: number }, resto: 'erra' | 'branco' = 'erra') => {
    const s = criarSimulado(s1, 'Simulado 1', t0);
    const falta = { ...certas };
    for (const q of s1) {
      if (falta[q.mat]-- > 0) s.respostas[q.id] = q.gab;
      else if (resto === 'erra') s.respostas[q.id] = outra(q.gab);
    }
    return { ...s, fim: mais(2 * 3_600_000).toISOString() };
  };

  it('dá 2 pontos por acerto', () => {
    expect(corrigir(feito({ POR: 10, LEG: 15, ESP: 25 }), mapa)).toMatchObject({ nota: 100, acertos: 50, aprovado: true, erradas: [] });
    expect(corrigir(feito({ POR: 8, LEG: 12, ESP: 21 }), mapa)).toMatchObject({ nota: 82, aprovado: true });
  });

  it('50 pontos com os mínimos passa; 48 não', () => {
    expect(corrigir(feito({ POR: 2, LEG: 2, ESP: 21 }), mapa)).toMatchObject({ nota: 50, aprovado: true });
    const c = corrigir(feito({ POR: 2, LEG: 2, ESP: 20 }), mapa);
    expect(c).toMatchObject({ nota: 48, aprovado: false, motivos: ['menos de 50 pontos'] });
  });

  it('reprova por mínimo de matéria mesmo com nota alta', () => {
    expect(corrigir(feito({ POR: 1, LEG: 15, ESP: 25 }), mapa)).toMatchObject({ nota: 82, aprovado: false, motivos: ['menos de 2 acertos em POR'] });
    expect(corrigir(feito({ POR: 10, LEG: 1, ESP: 25 }), mapa).motivos).toEqual(['menos de 2 acertos em LEG']);
    expect(corrigir(feito({ POR: 10, LEG: 15, ESP: 4 }), mapa).motivos).toEqual(['menos de 5 acertos em ESP']);
  });

  it('em branco conta como erro na nota, mas não entra na estatística', () => {
    const s = feito({ POR: 5, LEG: 5, ESP: 10 }, 'branco');
    expect(corrigir(s, mapa)).toMatchObject({ nota: 40, brancos: 30 });
    const r = respostasDoSimulado(s, mapa);
    expect(r).toHaveLength(20);
    expect(r.every((x) => x.acertou && x.simuladoId === s.id && x.em === s.fim)).toBe(true);
    expect(new Set([...r, ...respostasDoSimulado(s, mapa)].map((x) => x.id)).size).toBe(20);
  });

  it('não quebra se uma questão foi excluída depois', () => {
    const menos = new Map(mapa);
    menos.delete('s1-q01');
    expect(corrigir(feito({ POR: 10, LEG: 15, ESP: 25 }), menos).acertos).toBe(49);
  });
});

describe('cronômetro', () => {
  it('segue o relógio com o app fechado e sobrevive ao JSON', () => {
    const s = JSON.parse(JSON.stringify(criarSimulado([], 'x', t0)));
    expect(relogio(restante(s, t0))).toBe('3:30:00');
    expect(relogio(restante(s, mais(3_600_000 + 1000)))).toBe('2:29:59');
    expect(restante(s, mais(DURACAO_MS + 5))).toBe(0);
  });

  it('se o tempo acabou com o app fechado, entrega no limite', () => {
    const s = criarSimulado([], 'x', t0);
    expect(horaDaEntrega(s, mais(DURACAO_MS + 86_400_000)).getTime()).toBe(t0.getTime() + DURACAO_MS);
    expect(horaDaEntrega(s, mais(60_000))).toEqual(mais(60_000));
    expect(duracao(DURACAO_MS)).toBe('3h30');
  });
});

describe('erro vira card', () => {
  const saida = todas.find((q) => q.id === 's1-q26')!;
  const lista = todas.find((q) => q.id === 's1-q14')!;

  it('leva as alternativas só quando a pergunta depende delas', () => {
    expect(cardDoErro(lista, [], t0).frente).toContain('**B)**');
    expect(cardDoErro(todas.find((q) => q.id === 's1-q27')!, [], t0).frente).not.toContain('**B)**');
    expect(cardDoErro(saida, [], t0).verso).toContain(saida.alt[saida.gab]);
  });

  it('entra na fila de amanhã, na frente dos novos e fora do limite', () => {
    const c = cardDoErro(saida, [], t0);
    expect(proximoCard(filaCards([c], [], 20, t0), t0)).toBeUndefined();
    const amanha = mais(86_400_000);
    expect(proximoCard(filaCards([c], [], 0, amanha), amanha)?.id).toBe('erro-s1-q26');
    const r = revisar(c, 4, amanha);
    const novo = { ...c, id: 'n', origem: 'lei' as const, vence: t0.toISOString() };
    expect(filaCards([r.card, novo], [r.revisao], 1, amanha).novos.map((x) => x.id)).toEqual(['n']);
  });
});

describe('estatística', () => {
  const de = (tema: RegExp) => todas.filter((q) => tema.test(q.tema));

  it('ordena do pior para o melhor e separa quem tem menos de 3 respostas', () => {
    const crase = de(/^Crase/).map((q) => resp(q, true));
    const lei = de(/^Lei 8\.112/).slice(0, 4).map((q, i) => resp(q, i === 0));
    const ldb = de(/^LDB/).slice(0, 2).map((q) => resp(q, false));
    const r = resumir(todas, [...crase, ...lei, ...ldb, { ...lei[0]!, id: 'z', questaoId: 'apagada' }]);
    expect(r.ranking.map((l) => [l.assunto, l.certas, l.total])).toEqual([['Lei 8.112 (servidores)', 1, 4], ['Crase', 3, 3]]);
    expect(r.poucas.map((l) => l.assunto)).toEqual(['LDB']);
    expect(r.materias.get('LEG')).toEqual({ certas: 1, total: 6 });
  });

  it('a fila do dia reforça os assuntos fracos com questões inéditas', () => {
    const ontem = mais(-86_400_000);
    const r = de(/^CF/).slice(0, 5).map((q) => resp(q, false, ontem));
    const f = filaQuestoes(todas, r, 10, t0);
    expect(f.slice(0, 3).every((q) => r.some((x) => x.questaoId === q.id))).toBe(true);
    expect(f.slice(3, 7).every((q) => q.tema.startsWith('CF') && !r.some((x) => x.questaoId === q.id))).toBe(true);
    expect(new Set(f.map((q) => q.id)).size).toBe(10);
    expect(new Set(f.slice(7).map((q) => q.mat)).size).toBeGreaterThan(1);
  });
});
