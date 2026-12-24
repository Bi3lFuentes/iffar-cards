// Lê conteudo/*.yaml (questões) e conteudo/*.json (cards) e gera public/dados.json.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { converterSimulado, ordenarCards } from '../src/converter.ts';
import type { CardConteudo, Pacote, Questao, Texto } from '../src/tipos.ts';
import { validarPacote } from '../src/validar.ts';

const raiz = join(import.meta.dirname, '..');
const pasta = join(raiz, 'conteudo');
const textos: Texto[] = [];
const questoes: Questao[] = [];
const cards: CardConteudo[] = [];

for (const arquivo of readdirSync(pasta).sort()) {
  const conteudo = readFileSync(join(pasta, arquivo), 'utf8');
  if (/\.ya?ml$/i.test(arquivo)) {
    const r = converterSimulado(arquivo, parse(conteudo));
    textos.push(...r.textos);
    questoes.push(...r.questoes);
    console.log(`${arquivo}: ${r.questoes.length} questões`);
  } else if (/\.json$/i.test(arquivo)) {
    const p = validarPacote(JSON.parse(conteudo));
    cards.push(...(p.cards ?? []));
    console.log(`${arquivo}: ${p.cards?.length ?? 0} cards`);
  }
}

const pacote: Pacote = { versao: 1, textos, questoes, cards: ordenarCards(cards) };
validarPacote(pacote);
const hash = createHash('sha256').update(JSON.stringify(pacote)).digest('hex').slice(0, 12);
mkdirSync(join(raiz, 'public'), { recursive: true });
writeFileSync(join(raiz, 'public', 'dados.json'), JSON.stringify({ ...pacote, hash }));
console.log(`public/dados.json: ${questoes.length} questões, ${cards.length} cards, ${textos.length} textos (${hash})`);
