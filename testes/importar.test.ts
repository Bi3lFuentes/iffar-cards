import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { revisar } from '../src/agenda.ts';
import { abrirBanco, gravarAjustes, gravarRevisao, lerAjustes, type Banco } from '../src/banco.ts';
import { exportar, importar, prever, sincronizarConteudo } from '../src/importar.ts';
import type { Pacote } from '../src/tipos.ts';

const agora = new Date(2026, 11, 26, 9);
let db: Banco;
let n = 0;
const card = (id: string, frente = 'F') => ({ id, frente, verso: 'V', mat: 'LEG' as const, tema: 'T', origem: 'lei' as const });
const base = (): Pacote => ({
  versao: 1,
  hash: 'h1',
  textos: [{ id: 's1', titulo: 'T', corpo: 'corpo' }],
  questoes: [{ id: 's1-q01', mat: 'POR', tema: 'Crase', enunciado: 'E', alt: { A: 'a', B: 'b', C: 'c', D: 'd' }, gab: 'A', com: 'C', fonte: 'Simulado 1', textoId: 's1' }],
  cards: [card('c1'), card('c2')],
});

beforeEach(async () => { db = await abrirBanco(`teste-${n++}`); });

async function estudar(d: Banco, em = agora) {
  const r = revisar((await d.get('cards', 'c1'))!, 3, em);
  await gravarRevisao(d, r.card, r.revisao);
  await d.put('respostas', { id: `r-${em.getTime()}`, questaoId: 's1-q01', escolha: 'A', acertou: true, em: em.toISOString(), segundos: 9 });
  return r.card;
}

describe('importação por id', () => {
  it('cria com agenda nova e respeita a ordem', async () => {
    expect(await importar(db, base(), agora)).toEqual({ novos: 3, atualizados: 0, historico: 0 });
    const cards = await db.getAll('cards');
    expect(cards.map((c) => [c.agenda.state, c.ordem])).toEqual([[0, 0], [0, 1]]);
  });

  it('atualiza o texto sem apagar agenda, revisões nem respostas', async () => {
    await importar(db, base(), agora);
    const antes = await estudar(db);
    const novo = base();
    novo.cards![0]!.frente = 'Frente corrigida';
    novo.questoes![0]!.com = 'Comentário corrigido';
    await importar(db, novo, agora);
    const depois = (await db.get('cards', 'c1'))!;
    expect(depois.frente).toBe('Frente corrigida');
    expect(depois.agenda).toEqual(antes.agenda);
    expect(depois.vence).toBe(antes.vence);
    expect((await db.get('questoes', 's1-q01'))!.com).toBe('Comentário corrigido');
    expect(await db.count('revisoes')).toBe(1);
    expect(await db.count('respostas')).toBe(1);
  });

  it('não apaga o que não veio no arquivo', async () => {
    await importar(db, base(), agora);
    await importar(db, { versao: 1, cards: [card('ia-1')] }, agora);
    expect(await db.count('cards')).toBe(3);
    expect((await db.get('cards', 'ia-1'))!.ordem).toBe(2);
  });

  it('não grava nada quando um item é inválido', async () => {
    const ruim = base();
    ruim.cards!.push({ ...card('c3'), verso: '' });
    await expect(importar(db, ruim, agora)).rejects.toThrow(/cards\[2\] \(c3\): falta o verso/);
    expect(await db.count('cards')).toBe(0);
    await expect(importar(db, { versao: 2 }, agora)).rejects.toThrow(/Versão não reconhecida/);
    await expect(importar(db, [], agora)).rejects.toThrow(/não é um pacote/);
  });

  it('só reimporta o conteúdo quando o hash muda', async () => {
    expect(await sincronizarConteudo(db, base(), agora)).toBe(true);
    expect(await sincronizarConteudo(db, base(), agora)).toBe(false);
    expect(await sincronizarConteudo(db, { ...base(), hash: 'h2' }, agora)).toBe(true);
  });
});

describe('backup', () => {
  it('vai e volta por JSON em outro aparelho sem perder nada', async () => {
    await importar(db, base(), agora);
    await estudar(db);
    await gravarAjustes(db, { novosPorDia: 33 });
    const arquivo = JSON.stringify(await exportar(db));
    const outro = await abrirBanco(`teste-${n++}`);
    await sincronizarConteudo(outro, base(), agora);
    await importar(outro, JSON.parse(arquivo), agora);
    expect(await exportar(outro)).toEqual(JSON.parse(arquivo));
    expect((await lerAjustes(outro)).novosPorDia).toBe(33);
  });

  it('backup antigo não desfaz o estudo mais recente', async () => {
    await importar(db, base(), agora);
    await estudar(db);
    const antigo = JSON.parse(JSON.stringify(await exportar(db)));
    const recente = await estudar(db, new Date(2026, 11, 28, 9));
    const r = await importar(db, antigo, agora);
    expect(r.historico).toBe(0);
    expect((await db.get('cards', 'c1'))!.agenda).toEqual(recente.agenda);
    expect(await db.count('revisoes')).toBe(2);
  });

  it('não ressuscita card excluído nem perde simulado entregue', async () => {
    await sincronizarConteudo(db, base(), agora);
    await db.delete('cards', 'c2');
    await gravarAjustes(db, { excluidos: ['c2'] });
    const feito = { id: 'sim', inicio: agora.toISOString(), questaoIds: ['s1-q01'], respostas: {}, marcadas: [] };
    await db.put('simulados', { ...feito, fim: agora.toISOString() });
    const bk = JSON.parse(JSON.stringify(await exportar(db)));

    const outro = await abrirBanco(`teste-${n++}`);
    await sincronizarConteudo(outro, base(), agora);
    await outro.put('simulados', feito);
    await importar(outro, bk, agora);
    expect(await outro.getAllKeys('cards')).toEqual(['c1']);
    expect((await outro.get('simulados', 'sim'))!.fim).toBeDefined();
    await sincronizarConteudo(outro, { ...base(), hash: 'h9' }, agora);
    expect(await outro.getAllKeys('cards')).toEqual(['c1']);
    // Importar à mão o mesmo id traz de volta: foi um pedido explícito.
    await importar(outro, { versao: 1, cards: [card('c2')] }, agora);
    await sincronizarConteudo(outro, { ...base(), hash: 'h10' }, agora);
    expect(await outro.getAllKeys('cards')).toEqual(['c1', 'c2']);
  });
});

describe('edição no aparelho', () => {
  it('sobrevive à atualização do conteúdo e a um backup antigo, mas não a uma importação sua', async () => {
    await sincronizarConteudo(db, base(), agora);
    const antigo = JSON.parse(JSON.stringify(await exportar(db)));
    const editadoEm = agora.toISOString();
    await db.put('cards', { ...(await db.get('cards', 'c1'))!, frente: 'Minha frente', editadoEm });
    await db.put('questoes', { ...(await db.get('questoes', 's1-q01'))!, com: 'Meu comentário', editadoEm });

    await sincronizarConteudo(db, { ...base(), hash: 'h2' }, agora);
    await importar(db, antigo, agora);
    expect((await db.get('cards', 'c1'))!.frente).toBe('Minha frente');
    expect((await db.get('questoes', 's1-q01'))!.com).toBe('Meu comentário');

    await importar(db, { versao: 1, cards: [card('c1', 'Do chat')] }, agora);
    await sincronizarConteudo(db, { ...base(), hash: 'h3' }, agora);
    expect((await db.get('cards', 'c1'))!.frente).toBe('Do chat');
  });

  it('a prévia conta certo e não grava', async () => {
    await sincronizarConteudo(db, base(), agora);
    const p = await prever(db, { versao: 1, cards: [card('c1', 'X'), card('novo')] });
    expect(p).toMatchObject({ novos: 1, atualizados: 1, backup: false });
    expect((await db.get('cards', 'c1'))!.frente).toBe('F');
  });
});
