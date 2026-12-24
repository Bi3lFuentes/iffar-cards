import { describe, expect, it } from 'vitest';
import { agendaNova, desfazer, filaCards, intervaloMaximo, previsao, proximoCard, revisar, venceu } from '../src/agenda.ts';
import { diaLocal, diasAteProva } from '../src/datas.ts';
import { filaQuestoes } from '../src/fila-questoes.ts';
import type { Card, Nota, Questao, Resposta } from '../src/tipos.ts';

const t0 = new Date(2026, 11, 26, 9);
const mais = (min: number, d = t0) => new Date(d.getTime() + min * 60_000);
const novo = (id = 'c', ordem = 0): Card => {
  const agenda = agendaNova(t0);
  return { id, frente: 'f', verso: 'v', mat: 'LEG', tema: 't', origem: 'lei', agenda, vence: agenda.due, suspenso: false, ordem };
};

describe('agendamento', () => {
  it('"Errei" volta em minutos e "Fácil" só em dias', () => {
    expect(+new Date(revisar(novo(), 1, t0).card.vence) - +t0).toBeLessThanOrEqual(10 * 60_000);
    expect(+new Date(revisar(novo(), 4, t0).card.vence) - +t0).toBeGreaterThan(24 * 3_600_000);
  });

  it('nota melhor nunca traz o card antes', () => {
    let c = novo();
    let em = t0;
    for (let i = 0; i < 4; i++) {
      const v = ([1, 2, 3, 4] as Nota[]).map((n) => +new Date(revisar(c, n, em).card.vence));
      expect([...v].sort((a, b) => a - b)).toEqual(v);
      c = revisar(c, 3, em).card;
      em = new Date(c.vence);
    }
  });

  it('todo card acertado volta antes da prova', () => {
    for (const dias of [0, 5, 15, 25, 33]) {
      let em = new Date(2026, 11, 26 + dias, 9);
      let c = novo();
      for (let i = 0; i < 3; i++) {
        const r = revisar(c, 4, em);
        c = r.card;
        expect(diaLocal(c.vence) <= '2027-01-31').toBe(true);
        if (diasAteProva(new Date(c.vence)) <= 0) break;
        em = new Date(c.vence);
      }
    }
    expect(intervaloMaximo(new Date(2027, 0, 30))).toBe(1);
    expect(intervaloMaximo(new Date(2027, 1, 2))).toBeGreaterThan(1000);
  });

  it('desfazer devolve o card exatamente como estava', () => {
    const a = revisar(novo(), 3, t0).card;
    const b = revisar(a, 1, mais(15));
    expect(desfazer(b.card, b.revisao)).toEqual(a);
  });

  it('aceita a agenda depois de ir e voltar do JSON', () => {
    const c = JSON.parse(JSON.stringify(revisar(novo(), 3, t0).card)) as Card;
    expect(() => revisar(c, 3, mais(20))).not.toThrow();
    expect(previsao(c, mais(20))[1]).toMatch(/min$/);
  });

  it('card em revisão vence no dia inteiro, não na hora', () => {
    const c = revisar(novo(), 4, t0).card;
    const dia = new Date(c.vence);
    expect(venceu(c, new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), 0, 5))).toBe(true);
    expect(venceu(c, new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() - 1, 23, 50))).toBe(false);
  });
});

describe('fila de cards', () => {
  it('limita os novos do dia e desconta os já vistos', () => {
    const cards = Array.from({ length: 5 }, (_, i) => novo(`c${i}`, i));
    expect(filaCards(cards, [], 3, t0).novos.map((c) => c.id)).toEqual(['c0', 'c1', 'c2']);
    const r = revisar(cards[0]!, 4, t0);
    const depois = [r.card, ...cards.slice(1)];
    expect(filaCards(depois, [r.revisao], 3, t0).novos.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(filaCards(depois, [r.revisao], 3, mais(1440)).novos).toHaveLength(3);
  });

  it('mostra vencidos antes de novos e adianta os que voltam em minutos', () => {
    const errado = revisar(novo('a'), 1, t0);
    const outro = novo('b', 1);
    expect(proximoCard(filaCards([errado.card, outro], [errado.revisao], 9, t0), t0)!.id).toBe('b');
    expect(proximoCard(filaCards([errado.card], [errado.revisao], 9, t0), t0)!.id).toBe('a');
    expect(proximoCard(filaCards([errado.card, outro], [errado.revisao], 9, mais(11)), mais(11))!.id).toBe('a');
  });

  it('deixa de fora os suspensos', () => {
    const f = filaCards([{ ...novo(), suspenso: true }], [], 9, t0);
    expect(proximoCard(f, t0)).toBeUndefined();
  });
});

describe('fila de questões', () => {
  const qs = Array.from({ length: 20 }, (_, i) => ({ id: `q${String(i).padStart(2, '0')}`, mat: i % 2 ? 'LEG' : 'ESP' }) as Questao);
  const resp = (questaoId: string, acertou: boolean, em: Date): Resposta => ({ id: questaoId + +em, questaoId, acertou, escolha: 'A', em: em.toISOString(), segundos: 1 });
  const ontem = mais(-1440);

  it('traz até 3 erros antigos e completa com as nunca vistas', () => {
    const r = ['q00', 'q01', 'q02', 'q03', 'q04'].map((id) => resp(id, false, ontem));
    const f = filaQuestoes(qs, r, 10, t0).map((q) => q.id);
    expect(f.slice(0, 3)).toEqual(['q00', 'q01', 'q02']);
    expect(f.slice(3).every((id) => id > 'q04')).toBe(true);
    expect(f).toHaveLength(10);
  });

  it('não repete questão no mesmo dia e considera só a última tentativa', () => {
    const r = [resp('q00', false, ontem), resp('q00', true, t0), resp('q01', true, t0)];
    const f = filaQuestoes(qs, r, 20, t0).map((q) => q.id);
    expect(f).not.toContain('q00');
    expect(f).not.toContain('q01');
    expect(filaQuestoes(qs, r, 0, t0)).toEqual([]);
  });

  it('sem novas, volta às respondidas há mais tempo', () => {
    const r = qs.map((q, i) => resp(q.id, true, mais(-1440 * (i + 1))));
    expect(filaQuestoes(qs, r, 2, t0).map((q) => q.id)).toEqual(['q19', 'q18']);
  });
});
