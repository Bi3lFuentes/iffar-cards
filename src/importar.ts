import { agendaNova } from './agenda.ts';
import { gravarAjustes, lerAjustes, type Banco } from './banco.ts';
import type { Card, Pacote } from './tipos.ts';
import { validarPacote } from './validar.ts';

export interface ResultadoImportacao {
  novos: number;
  atualizados: number;
  historico: number; // respostas, revisões e simulados acrescentados
}

/**
 * Atualiza por id e nunca apaga: o texto do card muda, a agenda e as respostas ficam.
 * A agenda só é trocada quando vem de um backup mais recente que o aparelho.
 * De onde vem o pacote decide quem ganha quando o item foi mexido no aparelho:
 * - "conteudo" (atualização do app) e backup não sobrescrevem edição mais nova nem ressuscitam o que foi excluído;
 * - "usuario" (JSON ou CSV que você importou) sempre vale.
 */
export async function importar(
  db: Banco,
  entrada: unknown,
  agora = new Date(),
  de: 'usuario' | 'conteudo' = 'usuario',
): Promise<ResultadoImportacao> {
  const p: Pacote = validarPacote(entrada);
  const backup = p.ajustes !== undefined;
  const ajustes = await lerAjustes(db);
  const excluidos = new Set([...(ajustes.excluidos ?? []), ...(p.ajustes?.excluidos ?? [])]);
  const respeitar = backup || de === 'conteudo';
  const vale = (i: { id: string }) => !respeitar || !excluidos.has(i.id);
  const edicaoLocal = (atual: { editadoEm?: string } | undefined, novo: { editadoEm?: string }) =>
    respeitar && (atual?.editadoEm ?? '') > (novo.editadoEm ?? '');

  // O que você importou à mão conta como edição sua: a próxima atualização do app não desfaz.
  const carimbo = respeitar ? {} : { editadoEm: agora.toISOString() };
  const res: ResultadoImportacao = { novos: 0, atualizados: 0, historico: 0 };
  const tx = db.transaction(['textos', 'questoes', 'cards', 'respostas', 'revisoes', 'simulados'], 'readwrite');

  const textos = tx.objectStore('textos');
  for (const t of p.textos ?? []) void textos.put(t);

  const lojaQ = tx.objectStore('questoes');
  const questoes = new Map((await lojaQ.getAll()).map((q) => [q.id, q]));
  for (const q of (p.questoes ?? []).filter(vale)) {
    const atual = questoes.get(q.id);
    if (edicaoLocal(atual, q)) continue;
    atual ? res.atualizados++ : res.novos++;
    void lojaQ.put({ ...q, fonte: q.fonte ?? 'manual', ...carimbo });
  }

  const loja = tx.objectStore('cards');
  const atuais = new Map((await loja.getAll()).map((c) => [c.id, c]));
  let ordem = Math.max(-1, ...[...atuais.values()].map((c) => c.ordem));
  for (const c of (p.cards ?? []).filter(vale)) {
    const atual = atuais.get(c.id);
    atual ? res.atualizados++ : res.novos++;
    const maisRecente = c.agenda && (c.agenda.last_review ?? '') > (atual?.agenda.last_review ?? '');
    const agenda = !atual ? (c.agenda ?? agendaNova(agora)) : maisRecente ? c.agenda! : atual.agenda;
    const texto = edicaoLocal(atual, c) ? atual : c;
    const card: Card = {
      ...atual,
      ...c,
      ...texto,
      ...carimbo,
      id: c.id,
      agenda,
      vence: agenda.due,
      suspenso: (maisRecente || !atual ? c.suspenso : atual.suspenso) ?? false,
      ordem: c.ordem ?? atual?.ordem ?? ++ordem,
    } as Card;
    void loja.put(card);
  }

  if (respeitar) {
    for (const id of excluidos) {
      if (questoes.has(id)) void lojaQ.delete(id);
      if (atuais.has(id)) void loja.delete(id);
    }
  } else {
    for (const i of [...(p.cards ?? []), ...(p.questoes ?? [])]) excluidos.delete(i.id);
  }

  for (const nome of ['respostas', 'revisoes'] as const) {
    const l = tx.objectStore(nome);
    const ids = new Set(await l.getAllKeys());
    for (const item of p[nome] ?? []) {
      if (ids.has(item.id)) continue;
      res.historico++;
      void l.put(item as never);
    }
  }
  const lojaS = tx.objectStore('simulados');
  const simulados = new Map((await lojaS.getAll()).map((s) => [s.id, s]));
  for (const s of p.simulados ?? []) {
    const atual = simulados.get(s.id);
    if (atual && (atual.fim || !s.fim)) continue; // um simulado entregue nunca volta a ficar em andamento
    res.historico++;
    void lojaS.put(s);
  }
  await tx.done;

  const ultimoBackup = [ajustes.ultimoBackup, p.ajustes?.ultimoBackup].filter(Boolean).sort().at(-1);
  await gravarAjustes(db, { ...p.ajustes, excluidos: [...excluidos], ...(ultimoBackup ? { ultimoBackup } : {}) });
  return res;
}

/** Só reimporta o conteúdo do app quando ele muda (o hash vem do conversor). */
export async function sincronizarConteudo(db: Banco, pacote: Pacote, agora = new Date()): Promise<boolean> {
  if ((await db.get('meta', 'hash')) === pacote.hash) return false;
  await importar(db, pacote, agora, 'conteudo');
  await db.put('meta', pacote.hash, 'hash');
  return true;
}

/** O que a importação faria, para mostrar antes de gravar. */
export async function prever(db: Banco, entrada: unknown): Promise<{ pacote: Pacote; novos: number; atualizados: number; backup: boolean }> {
  const pacote = validarPacote(entrada);
  const [q, c] = await Promise.all([db.getAllKeys('questoes'), db.getAllKeys('cards')]);
  const existe = new Set<string>([...q, ...c]);
  const itens = [...(pacote.questoes ?? []), ...(pacote.cards ?? [])];
  const atualizados = itens.filter((i) => existe.has(i.id)).length;
  return { pacote, novos: itens.length - atualizados, atualizados, backup: pacote.ajustes !== undefined };
}

export async function exportar(db: Banco): Promise<Pacote> {
  const [textos, questoes, cards, respostas, revisoes, simulados, ajustes] = await Promise.all([
    db.getAll('textos'),
    db.getAll('questoes'),
    db.getAll('cards'),
    db.getAll('respostas'),
    db.getAll('revisoes'),
    db.getAll('simulados'),
    lerAjustes(db),
  ]);
  return { versao: 1, textos, questoes, cards, respostas, revisoes, simulados, ajustes };
}
