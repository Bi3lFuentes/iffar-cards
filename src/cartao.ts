// O flashcard: frente, verso, notas e desfazer. Usado na aba Cards e no Estudar.
import { filaCards, previsao, proximoCard, revisar, desfazer as voltar, type FilaCards } from './agenda.ts';
import { apagarRevisao, gravarRevisao } from './banco.ts';
import type { Estado } from './estado.ts';
import { esc, md } from './html.ts';
import { textoBase } from './pergunta.ts';
import type { Card, Nota } from './tipos.ts';

const NOTAS: [Nota, string, string][] = [
  [1, 'Errei', 'não lembrei ou lembrei errado'],
  [2, 'Difícil', 'acertei, mas com esforço'],
  [3, 'Acertei', 'lembrei bem'],
  [4, 'Fácil', 'lembrei na hora'],
];
/** Nas primeiras revisões a tela explica os botões; depois sai do caminho. */
const APRENDENDO_A_USAR = 10;

export class SessaoCards {
  verso = false;
  private atual: string | undefined;
  private feitas: string[] = []; // ids das revisões desta sessão, para desfazer
  private e: Estado;
  private filtro: (c: Card) => boolean;

  constructor(e: Estado, filtro: (c: Card) => boolean = () => true) {
    this.e = e;
    this.filtro = filtro;
  }

  fila(agora = new Date()): FilaCards {
    return filaCards([...this.e.cards.values()], this.e.revisoes, this.e.ajustes.novosPorDia, agora, this.filtro);
  }

  /** Mantém o mesmo card na tela até ele receber nota, ser suspenso ou excluído. */
  card(): Card | undefined {
    const c = this.atual ? this.e.cards.get(this.atual) : undefined;
    if (c && !c.suspenso) return c;
    const agora = new Date();
    const p = proximoCard(this.fila(agora), agora);
    this.atual = p?.id;
    this.verso = false;
    return p;
  }

  get podeDesfazer(): boolean { return this.feitas.length > 0; }
  get quantas(): number { return this.feitas.length; }

  async nota(n: Nota): Promise<void> {
    const c = this.card();
    if (!c || !this.verso) return;
    this.verso = false; // evita gravar duas vezes com toque duplo
    const r = revisar(c, n, new Date());
    await gravarRevisao(this.e.db, r.card, r.revisao);
    this.e.cards.set(c.id, r.card);
    this.e.revisoes.push(r.revisao);
    this.feitas.push(r.revisao.id);
    this.atual = undefined;
  }

  async desfazer(): Promise<void> {
    const id = this.feitas.pop();
    const i = this.e.revisoes.findIndex((r) => r.id === id);
    const r = this.e.revisoes[i];
    const c = r && this.e.cards.get(r.cardId);
    if (!r || !c) return;
    const antes = voltar(c, r);
    await apagarRevisao(this.e.db, antes, r.id);
    this.e.cards.set(c.id, antes);
    this.e.revisoes.splice(i, 1);
    this.atual = c.id;
    this.verso = false;
  }

  html(): string {
    const c = this.card();
    if (!c) return '';
    const p = this.verso ? previsao(c, new Date()) : undefined;
    const origem = c.questaoId ? this.e.porId.get(c.questaoId) : undefined;
    const longo = c.frente.length > 170 ? 'longo' : '';
    return `
      <article class="card ${longo} ${this.verso ? 'aberto' : ''}" ${this.verso ? '' : 'data-acao="virar"'}>
        <p class="rotulo">${esc(c.tema)}${c.origem === 'erro' ? '<span>De um erro seu</span>' : ''}</p>
        ${origem ? textoBase(this.e, origem, false) : ''}
        <div class="frente md" id="foco" tabindex="-1">${md(c.frente)}</div>
        ${this.verso ? `<div class="verso md">${md(c.verso)}</div>
          ${this.e.revisoes.length < APRENDENDO_A_USAR ? `<div class="ajuda"><b>Compare com o que você pensou e escolha:</b>
            <ul>${NOTAS.map(([, nome, quando]) => `<li><b>${nome}</b>: ${quando}</li>`).join('')}</ul>
            <p>Embaixo de cada botão está em quanto tempo o card volta.</p></div>` : ''}
          <p class="acoes discretas"><button class="link" data-acao="editar" data-v="cards:${esc(c.id)}">Editar</button><button class="link" data-acao="suspender" data-v="${esc(c.id)}">Não mostrar mais</button></p>` : ''}
      </article>
      <div class="rodape">
        ${p
          ? `<p class="pergunta" id="como-foi">Você lembrou a resposta?</p><div class="notas" role="group" aria-labelledby="como-foi">${NOTAS.map(([n, nome]) =>
              `<button class="nota n${n}" data-acao="nota" data-v="${n}"><b>${nome}</b><small>em ${p[n]}</small></button>`).join('')}</div>`
          : '<p class="pergunta">Responda de cabeça antes de ver</p><button class="principal" data-acao="virar">Mostrar resposta</button>'}
      </div>`;
  }
}
