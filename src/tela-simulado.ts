// Simulado: escolher, fazer, entregar, ver o resultado e rever os erros.
import { NOME_MATERIA } from './assuntos.ts';
import { cardDoErro, idCardErro } from './card-erro.ts';
import { gravarAjustes } from './banco.ts';
import { questoesLivres, salvarCard, simuladoAberto, type Estado } from './estado.ts';
import { esc, md, plural } from './html.ts';
import { alternativas, comentario, textoBase } from './pergunta.ts';
import { corrigir, criarSimulado, duracao, horaDaEntrega, relogio, respostasDoSimulado, restante, sortear } from './simulado.ts';
import { DURACAO_MS, FORMATO, MATERIAS, type Letra, type Questao, type Simulado } from './tipos.ts';

const FONTE_COMPLETA = MATERIAS.reduce((n, m) => n + FORMATO[m].questoes, 0);

/** Simulados prontos: a fonte tem o número exato de questões de cada matéria. */
export const prontos = (e: Estado): string[] =>
  [...new Set(e.questoes.map((q) => q.fonte))].sort().filter((f) => {
    const qs = e.questoes.filter((q) => q.fonte === f);
    return MATERIAS.every((m) => qs.filter((q) => q.mat === m).length === FORMATO[m].questoes);
  });

export async function comecar(e: Estado, qual: string): Promise<Simulado> {
  if (simuladoAberto(e)) throw new Error('Já existe um simulado em andamento.');
  const questoes = qual === 'sorteado'
    ? sortear(questoesLivres(e), e.respostas)
    : e.questoes.filter((q) => q.fonte === qual).sort((a, b) => a.id.localeCompare(b.id));
  const s = criarSimulado(questoes, qual === 'sorteado' ? 'Sorteado' : qual, new Date());
  await e.db.put('simulados', s);
  e.simulados.push(s);
  return s;
}

export async function entregar(e: Estado, s: Simulado): Promise<void> {
  if (s.fim) return;
  s.fim = horaDaEntrega(s, new Date()).toISOString();
  const respostas = respostasDoSimulado(s, e.porId);
  const tx = e.db.transaction(['simulados', 'respostas'], 'readwrite');
  void tx.objectStore('simulados').put(s);
  for (const r of respostas) void tx.objectStore('respostas').put(r);
  await tx.done;
  e.respostas.push(...respostas);
  // Já foi feito: as questões dele podem entrar no treino.
  if (s.titulo && e.ajustes.guardados.includes(s.titulo)) {
    e.ajustes = await gravarAjustes(e.db, { guardados: e.ajustes.guardados.filter((g) => g !== s.titulo) });
  }
}

export async function apagarSimulado(e: Estado, s: Simulado): Promise<void> {
  const tx = e.db.transaction(['simulados', 'respostas'], 'readwrite');
  void tx.objectStore('simulados').delete(s.id);
  for (const r of e.respostas) if (r.simuladoId === s.id) void tx.objectStore('respostas').delete(r.id);
  await tx.done;
  e.simulados = e.simulados.filter((x) => x.id !== s.id);
  e.respostas = e.respostas.filter((r) => r.simuladoId !== s.id);
}

export function escolherHtml(e: Estado): string {
  const aberto = simuladoAberto(e);
  const topo = '<header class="topo"><h1 id="foco" tabindex="-1">Simulado</h1></header>';
  if (aberto) {
    const feitas = Object.values(aberto.respostas).filter(Boolean).length;
    return `${topo}<section class="destaque"><h2>${esc(aberto.titulo ?? 'Simulado')} em andamento</h2>
      <p><b class="relogio" data-relogio>${relogio(restante(aberto, new Date()))}</b> restantes, ${feitas} de ${aberto.questaoIds.length} respondidas</p>
      <button class="principal" data-acao="continuar">Continuar</button></section>`;
  }
  const livres = questoesLivres(e).length;
  const linha = (qual: string, nome: string, detalhe: string) =>
    `<li class="linha"><div><b>${esc(nome)}</b><p class="nota-texto">${detalhe}</p></div><button class="secundario curto" data-acao="comecar" data-v="${esc(qual)}">Começar</button></li>`;
  const ultimo = (f: string) => e.simulados.filter((s) => s.titulo === f && s.fim).at(-1);
  return `${topo}
    <p>50 questões em 3h30, como na prova: 10 de Português, 15 de Legislação e 25 de Específicas. O tempo corre mesmo com o app fechado.</p>
    <ul class="lista">
      ${prontos(e).map((f) => {
        const u = ultimo(f);
        const vistas = new Set(e.respostas.map((r) => r.questaoId));
        const ineditas = e.questoes.filter((q) => q.fonte === f && !vistas.has(q.id)).length;
        return linha(f, f, u ? `Última nota: ${corrigir(u, e.porId).nota} pontos` : ineditas === FONTE_COMPLETA ? 'Inédito, na ordem original' : `Na ordem original, ${plural(ineditas, 'questão inédita', 'questões inéditas')}`);
      }).join('')}
      ${linha('sorteado', 'Sorteado', `Entre as ${livres} questões liberadas no treino, inéditas primeiro`)}
    </ul>`;
}

/** Bolhas numeradas, como a folha de respostas. */
function grade(e: Estado, s: Simulado, acao: string, classe: (id: string) => [string, string]): string {
  let n = 0;
  return MATERIAS.map((m) => {
    const ids = s.questaoIds.map((id, i) => ({ id, i })).filter(({ id }) => e.porId.get(id)?.mat === m);
    if (!ids.length) return '';
    return `<section><h2>${NOME_MATERIA[m]}</h2><div class="grade">${ids.map(({ id, i }) => {
      const [c, leitura] = classe(id);
      n++;
      return `<button class="bolha ${c}" data-acao="${acao}" data-v="${i}" aria-label="Questão ${i + 1}, ${leitura}">${i + 1}</button>`;
    }).join('')}</div></section>`;
  }).join('') + (n < s.questaoIds.length ? '<p class="nota-texto">Uma ou mais questões deste simulado foram excluídas.</p>' : '');
}

const navegar = (i: number, total: number, meio = '') => `
  <div class="rodape tres"><button class="secundario" data-acao="ir-questao" data-v="${i - 1}" ${i <= 0 ? 'disabled' : ''}>Anterior</button>
  ${meio}<button class="secundario" data-acao="ir-questao" data-v="${i + 1}" ${i >= total - 1 ? 'disabled' : ''}>Próxima</button></div>`;

export class Prova {
  indice = 0;
  naGrade = false;
  confirmar = false;
  readonly s: Simulado;
  private e: Estado;
  private textoAberto = true;

  constructor(e: Estado, s: Simulado) {
    this.e = e;
    this.s = s;
    // Ao voltar, abre na primeira em branco.
    this.indice = Math.max(0, s.questaoIds.findIndex((id) => !s.respostas[id]));
  }

  private questao(i = this.indice): Questao | undefined { return this.e.porId.get(this.s.questaoIds[i] ?? ''); }

  ir(i: number): void {
    const antes = this.questao()?.textoId;
    this.indice = Math.min(this.s.questaoIds.length - 1, Math.max(0, i));
    this.textoAberto = this.questao()?.textoId !== antes;
    this.naGrade = false;
    this.confirmar = false;
  }

  /** Tocar de novo na mesma letra apaga a marcação. Grava a cada toque. */
  async responder(l: Letra): Promise<void> {
    const id = this.s.questaoIds[this.indice]!;
    this.s.respostas[id] = this.s.respostas[id] === l ? null : l;
    await this.e.db.put('simulados', this.s);
  }

  async marcar(): Promise<void> {
    const id = this.s.questaoIds[this.indice]!;
    this.s.marcadas = this.s.marcadas.includes(id) ? this.s.marcadas.filter((x) => x !== id) : [...this.s.marcadas, id];
    await this.e.db.put('simulados', this.s);
  }

  html(): string {
    const { s } = this;
    const total = s.questaoIds.length;
    const feitas = s.questaoIds.filter((id) => s.respostas[id]).length;
    const falta = restante(s, new Date());
    const barra = `<div class="barra"><button class="link" data-ir="simulado">Sair</button>
      <b class="relogio ${falta < 600_000 ? 'acabando' : ''}" data-relogio role="timer" aria-label="Tempo restante">${relogio(falta)}</b>
      <button class="link" data-acao="grade">${this.naGrade ? 'Voltar' : 'Grade'}</button>
      <progress value="${feitas}" max="${total}" aria-label="Questões respondidas"></progress></div>`;
    if (this.naGrade) {
      const brancas = total - feitas;
      return `${barra}<div class="folha" id="foco" tabindex="-1">
        <p>${brancas ? `${plural(brancas, 'em branco', 'em branco')}` : 'Todas respondidas'}${s.marcadas.length ? ` e ${plural(s.marcadas.length, 'marcada', 'marcadas')} para revisar` : ''}</p>
        ${grade(this.e, s, 'ir-questao', (id) => {
          const m = s.marcadas.includes(id);
          return [`${s.respostas[id] ? 'marcada' : ''} ${m ? 'duvida' : ''}`, `${s.respostas[id] ? `resposta ${s.respostas[id]}` : 'em branco'}${m ? ', para revisar' : ''}`];
        })}</div>
        <div class="rodape">${this.confirmar
          ? `<p class="pergunta">${brancas ? `Entregar com ${plural(brancas, 'questão', 'questões')} em branco?` : 'Entregar agora?'}</p>
             <div class="dois"><button class="secundario" data-acao="cancelar">Continuar</button><button class="principal" data-acao="entregar">Entregar</button></div>
             <button class="link perigo" data-acao="descartar">Descartar sem corrigir</button>`
          : '<button class="principal" data-acao="confirmar">Entregar</button>'}</div>`;
    }
    const q = this.questao();
    const id = s.questaoIds[this.indice]!;
    const marcada = s.marcadas.includes(id);
    // Sem o tema à vista: na prova ele não aparece.
    return `${barra}<article class="questao">
        <p class="rotulo">Questão ${this.indice + 1} de ${total}${q ? `<span>${NOME_MATERIA[q.mat]}</span>` : ''}</p>
        ${q ? `${textoBase(this.e, q, this.textoAberto)}<div class="enunciado md" id="foco" tabindex="-1">${md(q.enunciado)}</div>${alternativas(q, s.respostas[id], false)}` : '<p id="foco" tabindex="-1">Esta questão foi excluída.</p>'}
      </article>${navegar(this.indice, total, `<button class="secundario ${marcada ? 'ativa' : ''}" data-acao="marcar" aria-pressed="${marcada}">${marcada ? 'Marcada' : 'Marcar'}</button>`)}`;
  }
}

export class Resultado {
  readonly s: Simulado;
  indice: number | undefined; // questão aberta na revisão
  confirmar = false;
  private e: Estado;
  private soErradas = false;

  constructor(e: Estado, s: Simulado) {
    this.e = e;
    this.s = s;
  }

  private lista(): number[] {
    const erradas = new Set(corrigir(this.s, this.e.porId).erradas);
    return this.s.questaoIds.map((_, i) => i).filter((i) => this.e.porId.has(this.s.questaoIds[i]!) && (!this.soErradas || erradas.has(this.s.questaoIds[i]!)));
  }

  /** `i` é a posição na prova; na revisão, Anterior e Próxima andam pela lista escolhida. */
  abrir(i: number): void { this.soErradas = false; this.indice = i; }
  reverErradas(): void { this.soErradas = true; this.indice = this.lista()[0]; }
  andar(posicao: number): void { this.indice = this.lista()[posicao]; }

  async cardsDosErros(): Promise<number> {
    let n = 0;
    for (const id of corrigir(this.s, this.e.porId).erradas) {
      if (this.e.cards.has(idCardErro(id))) continue;
      await salvarCard(this.e, cardDoErro(this.e.porId.get(id)!, this.e.cards.values(), new Date()));
      n++;
    }
    return n;
  }

  html(): string {
    const { s, e } = this;
    const c = corrigir(s, e.porId);
    if (this.indice !== undefined) {
      const lista = this.lista();
      const pos = lista.indexOf(this.indice);
      const q = e.porId.get(s.questaoIds[this.indice]!);
      if (q) return `
        <div class="barra"><button class="link" data-acao="ver-resultado">Resultado</button><b>${this.soErradas ? `Erro ${pos + 1} de ${lista.length}` : `Questão ${this.indice + 1}`}</b><span></span>
          <progress value="${pos + 1}" max="${lista.length}" aria-label="Progresso"></progress></div>
        <article class="questao"><p class="rotulo">${esc(q.tema)}<span>Questão ${this.indice + 1}</span></p>
          ${textoBase(e, q, false)}<div class="enunciado md" id="foco" tabindex="-1">${md(q.enunciado)}</div>
          ${alternativas(q, s.respostas[q.id], true)}${comentario(e, q, s.respostas[q.id])}</article>${navegar(pos, lista.length)}`;
      this.indice = undefined;
    }
    const semCard = c.erradas.filter((id) => !e.cards.has(idCardErro(id))).length;
    const tempo = new Date(s.fim!).getTime() - new Date(s.inicio).getTime();
    return `
      <div class="barra"><button class="link" data-ir="estatisticas">Sair</button><b>${esc(s.titulo ?? 'Simulado')}</b><span></span></div>
      <header class="nota-final ${c.aprovado ? 'certa' : 'errada'}"><h1 id="foco" tabindex="-1">${c.nota} pontos</h1>
        <p>${c.aprovado ? 'Aprovado: atingiu os 50 pontos e os mínimos.' : `Reprovado: ${esc(c.motivos.join('; ').replace(/POR|LEG|ESP/g, (m) => NOME_MATERIA[m as 'POR']))}.`}</p></header>
      <dl class="fila">
        ${MATERIAS.map((m) => `<div><dt>${NOME_MATERIA[m]}<small>mínimo ${c.materias[m].minimo}</small></dt><dd class="${c.materias[m].ok ? '' : 'baixo'}">${c.materias[m].acertos} <small>de ${c.materias[m].total}</small></dd></div>`).join('')}
        <div><dt>Tempo</dt><dd>${tempo >= DURACAO_MS ? '3h30 <small>esgotado</small>' : duracao(tempo)}</dd></div>
        ${c.brancos ? `<div><dt>Em branco</dt><dd>${c.brancos}</dd></div>` : ''}
      </dl>
      <div class="botoes">
        ${c.erradas.length ? `<button class="principal" data-acao="rever">Rever ${plural(c.erradas.length, 'erro', 'erros')}</button>` : ''}
        ${semCard ? `<button class="secundario" data-acao="cards-dos-erros">Transformar ${plural(semCard, 'erro em card', 'erros em cards')}</button>` : ''}
      </div>
      <div class="folha corrigida">${grade(e, s, 'abrir-questao', (id) => {
        const r = s.respostas[id];
        return !r ? ['vazia', 'em branco'] : r === e.porId.get(id)!.gab ? ['certa', 'certa'] : ['errada', 'errada'];
      })}</div>
      <p class="acoes fim">${this.confirmar
        ? '<span>Apagar também as respostas deste simulado da estatística?</span><button class="link" data-acao="cancelar">Não</button><button class="link perigo" data-acao="apagar-simulado">Apagar</button>'
        : '<button class="link perigo" data-acao="confirmar">Apagar simulado</button>'}</p>`;
  }
}
