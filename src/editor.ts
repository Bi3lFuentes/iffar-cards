// Criar e editar cards e questões, procurar na lista e conferir uma importação antes de gravar.
import { agendaNova, ehNovo } from './agenda.ts';
import { assunto, NOME_MATERIA, todosAssuntos } from './assuntos.ts';
import { excluir, nomeFonte, salvarCard, salvarQuestao, type Estado } from './estado.ts';
import { esc, md, plural } from './html.ts';
import { LETRAS, MATERIAS, type Card, type Letra, type Materia, type Pacote, type Questao } from './tipos.ts';

export type Tipo = 'cards' | 'questoes';
type Campos = Record<string, string>;

export class Editor {
  readonly tipo: Tipo;
  readonly id: string | undefined;
  confirmar = false;
  campos: Campos;
  private e: Estado;
  private temaOriginal = '';

  /** `sugestao` vem do filtro ou do último item criado, para cadastrar vários seguidos sem repetir a escolha. */
  constructor(e: Estado, tipo: Tipo, id?: string, sugestao: { mat: Materia; tema: string } = { mat: 'LEG', tema: todosAssuntos('LEG')[0]! }) {
    this.e = e;
    this.tipo = tipo;
    this.id = id;
    const item = id ? (tipo === 'cards' ? e.cards.get(id) : e.porId.get(id)) : undefined;
    this.campos = { mat: item?.mat ?? sugestao.mat, tema: item?.tema ?? sugestao.tema };
    if (item) this.temaOriginal = item.tema;
    if (tipo === 'cards') Object.assign(this.campos, { frente: (item as Card)?.frente ?? '', verso: (item as Card)?.verso ?? '' });
    else {
      const q = item as Questao | undefined;
      Object.assign(this.campos, { enunciado: q?.enunciado ?? '', com: q?.com ?? '', gab: q?.gab ?? '' });
      for (const l of LETRAS) this.campos[`alt${l}`] = q?.alt[l] ?? '';
    }
  }

  mudar(campo: string, valor: string): void {
    this.campos[campo] = valor;
    if (campo === 'mat') this.campos.tema = todosAssuntos(valor as Materia)[0]!;
  }

  /** Devolve o que falta, ou nada se gravou. */
  async salvar(): Promise<string | undefined> {
    const c = Object.fromEntries(Object.entries(this.campos).map(([k, v]) => [k, v.trim()])) as Campos;
    const agora = new Date();
    const comum = { mat: c.mat as Materia, tema: c.tema || 'Outros', editadoEm: agora.toISOString() };
    if (this.tipo === 'cards') {
      if (!c.frente || !c.verso) return `Escreva ${c.frente ? 'o verso' : 'a frente'} do card.`;
      const atual = this.id ? this.e.cards.get(this.id) : undefined;
      const agenda = atual?.agenda ?? agendaNova(agora);
      const ordem = atual?.ordem ?? Math.min(0, ...[...this.e.cards.values()].map((x) => x.ordem)) - 1; // card seu aparece antes dos prontos
      await salvarCard(this.e, {
        ...(atual ?? { id: `meu-${crypto.randomUUID()}`, origem: 'manual', agenda, vence: agenda.due, suspenso: false, ordem }),
        ...comum, frente: c.frente, verso: c.verso,
      });
      return undefined;
    }
    if (!c.enunciado) return 'Escreva o enunciado.';
    const vazia = LETRAS.find((l) => !c[`alt${l}`]);
    if (vazia) return `Escreva a alternativa ${vazia}.`;
    if (!c.gab) return 'Toque na bolha da alternativa certa.';
    const atual = this.id ? this.e.porId.get(this.id) : undefined;
    await salvarQuestao(this.e, {
      ...(atual ?? { id: `minha-${crypto.randomUUID()}`, fonte: 'manual' }),
      ...comum, enunciado: c.enunciado!, com: c.com!, gab: c.gab as Letra,
      alt: { A: c.altA!, B: c.altB!, C: c.altC!, D: c.altD! },
    });
    return undefined;
  }

  apagar(): Promise<void> { return excluir(this.e, this.tipo, this.id!); }

  html(): string {
    const { campos: c, tipo, id } = this;
    const area = (campo: string, nome: string, linhas: number, dica = '') =>
      `<label class="campo"><span>${nome}</span><textarea id="ed-${campo}" data-campo="${campo}" rows="${linhas}" placeholder="${esc(dica)}">${esc(c[campo])}</textarea></label>`;
    const temas = [...new Set([...(this.temaOriginal && assunto(c.mat as Materia, this.temaOriginal) !== 'Outros' ? [this.temaOriginal] : []), ...todosAssuntos(c.mat as Materia), c.tema!])];
    const card = id && tipo === 'cards' ? this.e.cards.get(id) : undefined;
    return `
      <div class="barra"><button class="link" data-acao="voltar">Cancelar</button><b>${id ? 'Editar' : tipo === 'cards' ? 'Novo card' : 'Nova questão'}</b><span></span></div>
      <form id="editor" class="editor">
        ${tipo === 'cards'
          ? area('frente', 'Frente', 3, 'Uma pergunta curta') + area('verso', 'Verso', 3, 'A resposta, com o artigo da lei')
          : `${area('enunciado', 'Enunciado', 5)}<fieldset><legend>Alternativas</legend><p class="nota-texto">Toque na bolha da certa.</p>${LETRAS.map((l) => `
              <div class="alt-campo"><label class="bolha ${c.gab === l ? 'marcada' : ''}"><input type="radio" class="so-leitor" name="gab" data-campo="gab" value="${l}" ${c.gab === l ? 'checked' : ''} aria-label="${l} é a certa">${l}</label>
              <textarea id="ed-alt${l}" data-campo="alt${l}" rows="1" aria-label="Alternativa ${l}">${esc(c[`alt${l}`])}</textarea></div>`).join('')}</fieldset>${area('com', 'Comentário', 3, 'Por que a certa está certa')}`}
        <fieldset class="segmentos"><legend>Matéria</legend>${MATERIAS.map((m) => `<label class="${c.mat === m ? 'ativa' : ''}"><input type="radio" class="so-leitor" name="mat" data-campo="mat" value="${m}" ${c.mat === m ? 'checked' : ''}>${m === 'POR' ? 'Português' : NOME_MATERIA[m]}</label>`).join('')}</fieldset>
        <label class="campo"><span>Assunto</span><select id="ed-tema" data-campo="tema">${temas.map((t) => `<option ${t === c.tema ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      </form>
      ${id ? `<p class="acoes">${card ? `<button class="link" data-acao="suspender" data-v="${esc(id)}">${card.suspenso ? 'Voltar a mostrar' : 'Não mostrar mais'}</button>` : ''}
        ${this.confirmar
          ? '<span>Excluir de vez?</span><button class="link" data-acao="cancelar">Não</button><button class="link perigo" data-acao="excluir">Excluir</button>'
          : '<button class="link perigo" data-acao="confirmar">Excluir</button>'}</p>` : ''}
      <div class="rodape ${id ? '' : 'dois'}">${id ? '' : '<button class="secundario" data-acao="salvar-outro">Salvar e criar outro</button>'}<button class="principal" data-acao="salvar">Salvar</button></div>`;
  }
}

const plano = (s: string) => s.replace(/```\w*|[*`_#\\]/g, ' ').replace(/\s+/g, ' ').trim();
const busca = (s: string) => plano(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const LIMITE = 50;

export class Lista {
  tipo: Tipo = 'cards';
  termo = '';
  private e: Estado;

  constructor(e: Estado) { this.e = e; }

  resultados(): string {
    const palavras = busca(this.termo).split(' ').filter(Boolean);
    const itens = this.tipo === 'cards'
      ? [...this.e.cards.values()].map((c) => ({ id: c.id, titulo: c.frente, tema: c.tema, tudo: `${c.frente} ${c.verso} ${c.tema}`, extra: c.suspenso ? 'Fora da fila' : ehNovo(c) ? 'Novo' : `Volta em ${new Date(c.vence).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`, ordem: c.ordem }))
      : this.e.questoes.map((q, i) => ({ id: q.id, titulo: q.enunciado, tema: q.tema, tudo: `${q.enunciado} ${Object.values(q.alt).join(' ')} ${q.tema}`, extra: q.fonte === 'manual' ? 'Minha' : nomeFonte(q.fonte), ordem: i }));
    const achados = itens.filter((i) => { const t = busca(i.tudo); return palavras.every((p) => t.includes(p)); }).sort((a, b) => a.ordem - b.ordem);
    if (!achados.length) return '<p class="nota-texto">Nada encontrado.</p>';
    return `<p class="conta">${plural(achados.length, 'encontrado', 'encontrados')}${achados.length > LIMITE ? `, mostrando ${LIMITE}` : ''}</p>
      <ul class="lista">${achados.slice(0, LIMITE).map((i) => `<li><button class="item" data-acao="editar" data-v="${this.tipo}:${esc(i.id)}"><span>${esc(plano(i.titulo).slice(0, 140))}</span><small>${esc(i.tema)}<i>${esc(i.extra)}</i></small></button></li>`).join('')}</ul>`;
  }

  html(): string {
    const aba = (t: Tipo, nome: string) => `<button data-acao="lista-tipo" data-v="${t}" class="${this.tipo === t ? 'ativa' : ''}" aria-pressed="${this.tipo === t}">${nome}</button>`;
    return `<div class="barra"><button class="link" data-acao="voltar">Voltar</button><b id="foco" tabindex="-1">Procurar</b><button class="link" data-acao="novo" data-v="${this.tipo}">${this.tipo === 'cards' ? 'Novo' : 'Nova'}</button></div>
      <div class="segmentos">${aba('cards', 'Cards')}${aba('questoes', 'Questões')}</div>
      <label><span class="so-leitor">Buscar</span><input id="busca" type="search" value="${esc(this.termo)}" placeholder="Palavra, artigo ou tema" autocomplete="off" enterkeyhint="search"></label>
      <div id="resultados">${this.resultados()}</div>`;
  }
}

export interface Previa { pacote: Pacote; novos: number; atualizados: number; backup: boolean; erros: string[] }

export function previaHtml(p: Previa): string {
  const cards = p.pacote.cards ?? [];
  const questoes = p.pacote.questoes ?? [];
  const historico = (p.pacote.respostas?.length ?? 0) + (p.pacote.revisoes?.length ?? 0);
  const nada = p.novos + p.atualizados + historico === 0;
  return `<div class="barra"><button class="link" data-acao="voltar">Cancelar</button><b id="foco" tabindex="-1">Conferir importação</b><span></span></div>
    <dl class="fila"><div><dt>Novos</dt><dd>${p.novos}</dd></div><div><dt>Já existem e serão atualizados</dt><dd>${p.atualizados}</dd></div>
      ${p.backup ? `<div><dt>Respostas e revisões no backup</dt><dd>${historico}</dd></div>` : ''}</dl>
    ${p.backup ? '<p class="nota-texto">É um backup: o que você estudou depois dele continua valendo.</p>' : ''}
    ${p.erros.length ? `<section class="comentario errada"><h2>${plural(p.erros.length, 'linha ficará', 'linhas ficarão')} de fora</h2><ul>${p.erros.slice(0, 10).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${p.erros.length > 10 ? `<p>E mais ${p.erros.length - 10}.</p>` : ''}</section>` : ''}
    ${!p.backup && cards.length ? `<h2 class="sub">Primeiros cards</h2>${cards.slice(0, 5).map((c) => `<article class="previa"><p class="rotulo">${esc(c.tema)}<span>${c.mat}</span></p><div class="md"><b>${md(c.frente)}</b>${md(c.verso)}</div></article>`).join('')}` : ''}
    ${!p.backup && questoes.length ? `<p class="nota-texto">${plural(questoes.length, 'questão', 'questões')} no arquivo.</p>` : ''}
    <div class="rodape"><button class="principal" data-acao="importar" ${nada ? 'disabled' : ''}>${nada ? 'Nada para importar' : 'Importar'}</button></div>`;
}

/** Para a rota sem API: copiar, colar no chat do Claude com o artigo e trazer o JSON de volta. */
export const PROMPT_CARDS = `Vou fazer a prova objetiva da Fundatec para Analista de TI – Desenvolvedor Python do IFFar. A banca cobra letra de lei e troca prazos, números, quem decide e verbos como poderá/deverá.

A partir do texto que colei no fim desta mensagem, crie flashcards curtos de pergunta e resposta: um fato por card, priorizando prazos, números, competências e exceções. Cite o artigo no verso. Nada que não esteja no texto.

Devolva só um JSON neste formato:
{ "versao": 1, "cards": [ { "id": "ia-lei-artigo-001", "frente": "...", "verso": "...", "mat": "LEG", "tema": "...", "origem": "ia" } ] }

- id: único, sem espaços, com a norma e o artigo.
- mat: POR, LEG ou ESP.
- tema: um destes, escrito igual:
${MATERIAS.map((m) => `  ${m}: ${todosAssuntos(m).join('; ')}`).join('\n')}

TEXTO:
`;
