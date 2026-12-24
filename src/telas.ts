import { assunto, assuntosDe, NOME_MATERIA } from './assuntos.ts';
import { SessaoCards } from './cartao.ts';
import { diaDaProva, diaLocal, diasAteProva, inicioDoDia, somarDias } from './datas.ts';
import { nomeFonte, questoesLivres, simuladoAberto, type Estado } from './estado.ts';
import { filaQuestoes, ultimas } from './fila-questoes.ts';
import { esc, plural } from './html.ts';
import { SessaoQuestoes } from './pergunta.ts';
import { relogio, restante } from './simulado.ts';
import { MATERIAS, type Materia } from './tipos.ts';

export interface Filtro { mat: Materia | ''; assunto: string; quais: '' | 'novas' | 'erradas' }
export const filtroVazio = (): Filtro => ({ mat: '', assunto: '', quais: '' });

const passa = (f: Filtro) => (i: { mat: Materia; tema: string }) =>
  (!f.mat || i.mat === f.mat) && (!f.assunto || assunto(i.mat, i.tema) === f.assunto);

export const novaSessaoCards = (e: Estado, f: Filtro) => new SessaoCards(e, passa(f));

export function novaSessaoQuestoes(e: Estado, f: Filtro): SessaoQuestoes {
  const ult = ultimas(e.respostas);
  const lista = questoesLivres(e).filter(passa(f)).filter((q) =>
    f.quais === 'novas' ? !ult.has(q.id) : f.quais === 'erradas' ? ult.get(q.id)?.acertou === false : true);
  // Sem filtro de situação, as nunca vistas vêm primeiro; o resto, da mais antiga para a mais recente.
  const quando = (id: string) => ult.get(id)?.em ?? '';
  if (!f.quais) lista.sort((a, b) => quando(a.id).localeCompare(quando(b.id)));
  return new SessaoQuestoes(e, lista);
}

export function questoesDeHoje(e: Estado) {
  const agora = new Date();
  const hoje = diaLocal(agora);
  const feitas = e.respostas.filter((r) => diaLocal(r.em) === hoje).length;
  return { feitas, fila: filaQuestoes(questoesLivres(e), e.respostas, e.ajustes.questoesPorDia - feitas, agora) };
}

export function filtrosHtml(e: Estado, f: Filtro, tipo: 'cards' | 'questoes'): string {
  const itens = tipo === 'cards' ? [...e.cards.values()] : questoesLivres(e);
  const op = (v: string, nome: string, atual: string) => `<option value="${esc(v)}" ${v === atual ? 'selected' : ''}>${esc(nome)}</option>`;
  return `<div class="filtros">
    <label><span class="so-leitor">Matéria</span><select id="f-mat" data-filtro="mat">${op('', 'Todas as matérias', f.mat)}${MATERIAS.map((m) => op(m, NOME_MATERIA[m], f.mat)).join('')}</select></label>
    ${f.mat ? `<label><span class="so-leitor">Assunto</span><select id="f-assunto" data-filtro="assunto">${op('', 'Todos os assuntos', f.assunto)}${assuntosDe(itens, f.mat).map((a) => op(a, a, f.assunto)).join('')}</select></label>` : ''}
    ${tipo === 'questoes' ? `<label><span class="so-leitor">Situação</span><select id="f-quais" data-filtro="quais">${op('', 'Todas as questões', f.quais)}${op('novas', 'Nunca respondidas', f.quais)}${op('erradas', 'Erradas na última vez', f.quais)}</select></label>` : ''}
  </div>`;
}

/** Os dias até a prova como um cartão-resposta: bolha preenchida = dia estudado. */
function calendario(e: Estado, agora: Date): string {
  const fim = diaDaProva();
  if (agora > somarDias(fim, 1)) return '';
  const estudados = new Set([...e.respostas, ...e.revisoes].map((r) => diaLocal(r.em)));
  const inicio = inicioDoDia(new Date(e.ajustes.inicio ?? agora));
  // Semanas de segunda a domingo: a prova cai num domingo e fecha a última linha.
  const segunda = (x: Date) => somarDias(x, -((x.getDay() + 6) % 7));
  let d = segunda(inicio);
  const limite = somarDias(segunda(fim), -35); // no máximo 6 semanas na tela
  if (d < limite) d = limite;
  const hoje = diaLocal(agora);
  const celulas: string[] = [];
  for (; d <= fim; d = somarDias(d, 1)) {
    const dia = diaLocal(d);
    const classe = [estudados.has(dia) ? 'marcada' : '', dia === hoje ? 'hoje' : '', d < inicio ? 'fora' : '', +d === +fim ? 'prova' : ''].join(' ');
    celulas.push(`<span class="bolha ${classe}">${d.getDate()}</span>`);
  }
  return `<div class="calendario" role="img" aria-label="${plural(estudados.size, 'dia estudado', 'dias estudados')} até agora">
    ${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((x) => `<b>${x}</b>`).join('')}${celulas.join('')}</div>`;
}

export function inicioHtml(e: Estado, extras: { instalar: string }): string {
  const agora = new Date();
  const dias = diasAteProva(agora);
  const f = new SessaoCards(e).fila(agora);
  const q = questoesDeHoje(e);
  const semana = e.respostas.filter((r) => new Date(r.em) >= somarDias(agora, -((agora.getDay() + 6) % 7)));
  const certas = semana.filter((r) => r.acertou).length;
  const nada = f.vencidos.length + f.novos.length + f.aguardando.length + q.fila.length === 0;
  const backup = e.ajustes.ultimoBackup ?? e.ajustes.inicio;
  const semBackup = e.revisoes.length + e.respostas.length > 0 && backup && +agora - +new Date(backup) > 7 * 86_400_000;
  const aberto = simuladoAberto(e);
  const atrasados = f.vencidos.filter((c) => diaLocal(c.vence) < diaLocal(agora));
  return `
    <header class="topo linha"><h1 id="foco" tabindex="-1">${dias > 1 ? `${dias} dias até a prova` : dias === 1 ? 'A prova é amanhã' : dias === 0 ? 'A prova é hoje' : 'A prova já passou'}</h1>
      <button class="engrenagem" data-ir="ajustes" aria-label="Ajustes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/></svg></button></header>
    ${calendario(e, agora)}
    ${aberto ? `<p class="dica">${esc(aberto.titulo ?? 'Simulado')} em andamento, <b class="relogio" data-relogio>${relogio(restante(aberto, agora))}</b> restantes. <button class="link" data-acao="continuar">Continuar</button></p>` : ''}
    <dl class="fila">
      <div><dt>Cards para revisar</dt><dd>${f.vencidos.length + f.aguardando.length}</dd></div>
      <div><dt>Cards novos hoje</dt><dd>${f.novos.length}</dd></div>
      <div><dt>Questões hoje</dt><dd>${q.fila.length}</dd></div>
      <div><dt>Questões na semana</dt><dd>${semana.length}${semana.length ? ` <small>${Math.round((100 * certas) / semana.length)}% certas</small>` : ''}</dd></div>
    </dl>
    ${atrasados.length ? `<p class="dica">${plural(atrasados.length, 'card venceu', 'cards venceram')} antes de hoje. Comece por ${atrasados.length === 1 ? 'ele' : 'eles'}.</p>` : ''}
    ${semBackup ? '<p class="dica">Seu último backup tem mais de 7 dias. <button class="link" data-ir="ajustes">Exportar agora</button></p>' : ''}
    ${extras.instalar}
    <div class="rodape"><button class="principal" data-acao="estudar" ${nada ? 'disabled' : ''}>${nada ? 'Tudo feito por hoje' : 'Estudar'}</button></div>`;
}

export function ajustesHtml(e: Estado, extras: { persistente: boolean | undefined; compartilha: boolean }): string {
  const fontes = [...new Set(e.questoes.map((q) => q.fonte))].sort();
  const numero = (id: 'novosPorDia' | 'questoesPorDia', nome: string, max: number, passo: number) => `
    <div class="linha"><span id="r-${id}">${nome}</span><div class="passo" role="group" aria-labelledby="r-${id}">
      <button data-acao="passo" data-v="${id}:-${passo}" aria-label="Diminuir" ${e.ajustes[id] <= 0 ? 'disabled' : ''}>−</button>
      <output>${e.ajustes[id]}</output>
      <button data-acao="passo" data-v="${id}:${passo}" aria-label="Aumentar" ${e.ajustes[id] >= max ? 'disabled' : ''}>+</button></div></div>`;
  return `
    <header class="topo"><h1 id="foco" tabindex="-1">Ajustes</h1></header>
    <section><h2>Ritmo diário</h2>
      ${numero('novosPorDia', 'Cards novos', 100, 5)}
      ${numero('questoesPorDia', 'Questões', 100, 5)}
    </section>
    <section><h2>Questões no treino</h2>
      <p class="nota-texto">O simulado que você entrega entra no treino sozinho. Deixe desligado o simulado que você ainda vai fazer cronometrado, para as questões chegarem inéditas.</p>
      ${fontes.map((f) => `<label class="linha"><span>${esc(nomeFonte(f))}</span><input type="checkbox" role="switch" data-fonte="${esc(f)}" ${e.ajustes.guardados.includes(f) ? '' : 'checked'}></label>`).join('')}
    </section>
    <section><h2>Cards e questões</h2>
      <div class="botoes">
        <button class="secundario" data-acao="abrir-lista">Procurar e editar</button>
        <label class="secundario">Importar arquivo<input id="arquivo" class="so-leitor" type="file" accept=".json,.csv,.txt,application/json,text/csv,text/plain"></label>
      </div>
      <p class="nota-texto">Aceita backup, JSON de cards e CSV com as colunas frente;verso;mat;tema. Você confere antes de gravar.</p>
      <details class="colar"><summary>Colar JSON ou planilha</summary>
        <label class="so-leitor" for="colado">Texto para importar</label><textarea id="colado" rows="5" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea>
        <button class="secundario" data-acao="colar">Conferir</button></details>
      <details class="colar"><summary>Gerar cards com o Claude</summary>
        <ol class="nota-texto"><li>Copie o prompt.</li><li>Cole no chat do Claude, com o artigo da lei no fim.</li><li>Copie o JSON da resposta e cole em "Colar JSON ou planilha".</li></ol>
        <button class="secundario" data-acao="copiar-prompt">Copiar prompt</button></details>
    </section>
    <section><h2>Backup</h2>
      <p class="nota-texto">${e.ajustes.ultimoBackup ? `Último em ${new Date(e.ajustes.ultimoBackup).toLocaleDateString('pt-BR')}.` : 'Nenhum backup feito ainda.'} O iPhone pode apagar dados de sites quando falta espaço${extras.persistente ? ', mas este app já tem armazenamento persistente' : ''}. Para restaurar, use Importar arquivo.</p>
      <div class="botoes">
        ${extras.compartilha ? '<button class="secundario" data-acao="exportar">Exportar arquivo</button>' : ''}
        <button class="secundario" data-acao="copiar">Copiar backup</button>
      </div>
    </section>
    <p class="nota-texto pe">${e.questoes.length} questões e ${e.cards.size} cards. Questões escritas para treino, não oficiais.</p>`;
}
