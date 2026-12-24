import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { AJUSTES_PADRAO, type Ajustes, type Card, type Questao, type Resposta, type Revisao, type Simulado, type Texto } from './tipos.ts';

interface Esquema extends DBSchema {
  textos: { key: string; value: Texto };
  questoes: { key: string; value: Questao };
  cards: { key: string; value: Card; indexes: { vence: string } };
  respostas: { key: string; value: Resposta; indexes: { questaoId: string; em: string } };
  revisoes: { key: string; value: Revisao; indexes: { cardId: string; em: string } };
  simulados: { key: string; value: Simulado };
  meta: { key: string; value: unknown };
}
export type Banco = IDBPDatabase<Esquema>;

export const abrirBanco = (nome = 'iffar-cards'): Promise<Banco> =>
  openDB<Esquema>(nome, 1, {
    upgrade(db) {
      db.createObjectStore('textos', { keyPath: 'id' });
      db.createObjectStore('questoes', { keyPath: 'id' });
      db.createObjectStore('cards', { keyPath: 'id' }).createIndex('vence', 'vence');
      const r = db.createObjectStore('respostas', { keyPath: 'id' });
      r.createIndex('questaoId', 'questaoId');
      r.createIndex('em', 'em');
      const v = db.createObjectStore('revisoes', { keyPath: 'id' });
      v.createIndex('cardId', 'cardId');
      v.createIndex('em', 'em');
      db.createObjectStore('simulados', { keyPath: 'id' });
      db.createObjectStore('meta');
    },
  });

export const lerAjustes = async (db: Banco): Promise<Ajustes> => ({
  ...AJUSTES_PADRAO,
  ...((await db.get('meta', 'ajustes')) as Partial<Ajustes> | undefined),
});

export async function gravarAjustes(db: Banco, mudanca: Partial<Ajustes>): Promise<Ajustes> {
  const tx = db.transaction('meta', 'readwrite');
  const novo = { ...AJUSTES_PADRAO, ...((await tx.store.get('ajustes')) as Partial<Ajustes> | undefined), ...mudanca };
  await tx.store.put(novo, 'ajustes');
  await tx.done;
  return novo;
}

/** A nota e a nova agenda são gravadas juntas: ou as duas, ou nenhuma. */
export async function gravarRevisao(db: Banco, card: Card, revisao: Revisao): Promise<void> {
  const tx = db.transaction(['cards', 'revisoes'], 'readwrite');
  await Promise.all([tx.objectStore('cards').put(card), tx.objectStore('revisoes').put(revisao), tx.done]);
}

export async function apagarRevisao(db: Banco, card: Card, revisaoId: string): Promise<void> {
  const tx = db.transaction(['cards', 'revisoes'], 'readwrite');
  await Promise.all([tx.objectStore('cards').put(card), tx.objectStore('revisoes').delete(revisaoId), tx.done]);
}
