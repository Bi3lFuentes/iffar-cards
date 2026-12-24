// Uma questão na tela: marcar, corrigir e comentar. Usada na aba Questões, no Estudar e na revisão do simulado.
import { idCardErro } from './card-erro.ts';
import type { Estado } from './estado.ts';
import { esc, md, mdLinha } from './html.ts';
import { LETRAS, type Letra, type Questao, type Resposta } from './tipos.ts';

export function textoBase(e: Estado, q: Questao, aberto: boolean): string {
  const t = q.textoId ? e.textos.get(q.textoId) : undefined;
  return t ? `<details class="texto" ${aberto ? 'open' : ''}><summary>Texto: ${esc(t.titulo)}</summary><div class="md">${md(t.corpo)}</div></details>` : '';
}

/** `corrigida` mostra certo e errado; sem ela, a marcação pode ser trocada, como no simulado. */
export function alternativas(q: Questao, escolha: Letra | null | undefined, corrigida: boolean): string {
  return `<div class="alts">${LETRAS.map((l) => {
    const estado = !corrigida ? '' : l === q.gab ? 'certa' : l === escolha ? 'errada' : 'neutra';
    const leitura = estado === 'certa' ? 'Alternativa correta: ' : estado === 'errada' ? 'Sua resposta, incorreta: ' : '';
    return `<button class="alt ${estado}" data-acao="responder" data-v="${l}" ${corrigida ? 'disabled' : `aria-pressed="${escolha === l}"`}>
      <span class="bolha ${escolha === l ? 'marcada' : ''}" aria-hidden="true">${l}</span>
      <span class="md"><span class="so-leitor">${l}. ${leitura}</span>${mdLinha(q.alt[l])}</span></button>`;
  }).join('')}</div>`;
}

export function comentario(e: Estado, q: Questao, escolha: Letra | null | undefined): string {
  const certa = escolha === q.gab;
  const jaTem = e.cards.has(idCardErro(q.id));
  return `<section class="comentario ${certa ? 'certa' : 'errada'}" id="comentario" tabindex="-1">
      <h2>${certa ? 'Você acertou' : `${escolha ? '' : 'Em branco. '}Resposta certa: ${q.gab}`}</h2><div class="md">${md(q.com)}</div></section>
    <p class="acoes">${certa ? '' : jaTem
      ? '<span class="nota-texto">Card criado, volta amanhã</span>'
      : `<button class="link" data-acao="virar-card" data-v="${esc(q.id)}">Virar card</button>`}
      <button class="link" data-acao="editar" data-v="questoes:${esc(q.id)}">Editar questão</button></p>`;
}

export class SessaoQuestoes {
  indice = 0;
  escolha: Letra | undefined;
  acertos = 0;
  feitas = 0;
  private ids: string[];
  private e: Estado;
  private desde = Date.now();
  private textoAberto = true;

  constructor(e: Estado, lista: Questao[]) {
    this.e = e;
    this.ids = lista.map((q) => q.id);
  }

  get total(): number { return this.ids.length; }

  /** Busca pelo id para refletir uma edição; questão excluída no meio do caminho é pulada. */
  get atual(): Questao | undefined {
    while (this.indice < this.ids.length && !this.e.porId.has(this.ids[this.indice]!)) {
      this.ids.splice(this.indice, 1);
      this.escolha = undefined;
    }
    return this.e.porId.get(this.ids[this.indice] ?? '');
  }

  async responder(letra: Letra): Promise<void> {
    const q = this.atual;
    if (!q || this.escolha) return;
    this.escolha = letra;
    const r: Resposta = {
      id: crypto.randomUUID(),
      questaoId: q.id,
      escolha: letra,
      acertou: letra === q.gab,
      em: new Date().toISOString(),
      segundos: Math.min(3600, Math.round((Date.now() - this.desde) / 1000)),
    };
    this.feitas++;
    if (r.acertou) this.acertos++;
    await this.e.db.put('respostas', r);
    this.e.respostas.push(r);
  }

  avancar(): void {
    const antes = this.atual?.textoId;
    this.indice++;
    this.escolha = undefined;
    this.desde = Date.now();
    // Questão seguinte com o mesmo texto: não obriga a rolar tudo de novo.
    this.textoAberto = this.atual?.textoId !== antes;
  }

  html(): string {
    const q = this.atual;
    if (!q) return '';
    return `
      <article class="questao">
        <p class="rotulo">${esc(q.tema)} ${q.fonte === 'manual' ? '' : `<span>${esc(q.fonte)}</span>`}</p>
        ${textoBase(this.e, q, this.textoAberto)}
        <div class="enunciado md" id="foco" tabindex="-1">${md(q.enunciado)}</div>
        ${alternativas(q, this.escolha, Boolean(this.escolha))}
        ${this.escolha ? comentario(this.e, q, this.escolha) : ''}
      </article>
      <div class="rodape">${this.escolha
        ? '<button class="principal" data-acao="proxima">Próxima</button>'
        : '<button class="secundario" data-acao="proxima">Pular</button>'}</div>`;
  }
}
