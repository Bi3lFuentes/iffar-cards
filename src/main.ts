import '@fontsource-variable/atkinson-hyperlegible-next/index.css';
import './estilo.css';
import { abrirBanco, gravarAjustes } from './banco.ts';
import { cardDoErro, idCardErro } from './card-erro.ts';
import type { SessaoCards } from './cartao.ts';
import { decodificar, lerImportacao } from './csv.ts';
import { diaLocal } from './datas.ts';
import { Editor, Lista, previaHtml, PROMPT_CARDS, type Previa, type Tipo } from './editor.ts';
import { carregar, salvarCard, simuladoAberto, type Estado } from './estado.ts';
import { esc, plural } from './html.ts';
import { exportar, importar, prever, sincronizarConteudo } from './importar.ts';
import { SessaoQuestoes } from './pergunta.ts';
import { relogio, restante } from './simulado.ts';
import { apagarSimulado, comecar, entregar, escolherHtml, Prova, Resultado } from './tela-simulado.ts';
import { estatisticasHtml } from './tela-estatisticas.ts';
import { ajustesHtml, filtrosHtml, filtroVazio, inicioHtml, novaSessaoCards, novaSessaoQuestoes, questoesDeHoje } from './telas.ts';
import type { Letra, Materia, Nota, Pacote } from './tipos.ts';

type Aba = 'inicio' | 'cards' | 'questoes' | 'simulado' | 'estatisticas';
type Tela = Aba | 'ajustes' | 'estudar' | 'prova' | 'resultado' | 'editor' | 'lista' | 'previa';
const ABAS: [Aba, string, string][] = [
  ['inicio', 'Início', '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>'],
  ['cards', 'Cards', '<rect x="4" y="7" width="13" height="13" rx="2"/><path d="M8 4h10a2 2 0 0 1 2 2v10"/>'],
  ['questoes', 'Questões', '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5" class="cheia"/><path d="M12 7h8M12 17h8"/>'],
  ['simulado', 'Simulado', '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 3h5"/>'],
  ['estatisticas', 'Estatísticas', '<path d="M4 20h16M7 16v-4M12 16V8M17 16V5"/>'],
];
/** Telas de tarefa: sem a barra de abas, com saída própria. */
const CHEIAS: Tela[] = ['estudar', 'prova', 'resultado', 'editor', 'lista', 'previa'];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
const alvo = $('tela')!;

let e: Estado;
let tela: Tela = 'inicio';
const filtros = { cards: filtroVazio(), questoes: filtroVazio() };
let cards: SessaoCards;
let perguntas: SessaoQuestoes;
let estudo: { cards: SessaoCards; perguntas?: SessaoQuestoes } | undefined;
let prova: Prova | undefined;
let resultado: Resultado | undefined;
let editor: Editor | undefined;
let lista: Lista | undefined;
let previa: Previa | undefined;
const pilha: Tela[] = []; // de onde se abriu lista, editor e prévia
let persistente: boolean | undefined;
let ocupado = false;

const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

let sumir: ReturnType<typeof setTimeout> | undefined;
let avisoFixo = false;
function avisar(html: string, fixo = false): void {
  const a = $('aviso')!;
  a.innerHTML = html;
  a.hidden = false;
  avisoFixo = fixo;
  clearTimeout(sumir);
  if (!fixo) sumir = setTimeout(() => { a.hidden = true; }, 4000);
}

function ir(para: Tela): void {
  if (para === 'cards') cards = novaSessaoCards(e, filtros.cards);
  if (para === 'questoes') perguntas = novaSessaoQuestoes(e, filtros.questoes);
  if (para === 'estudar') estudo = { cards: novaSessaoCards(e, filtroVazio()) };
  pilha.length = 0;
  tela = para;
  desenhar();
}

/** Abre por cima da tela atual; `voltar` retoma a sessão no ponto em que estava. */
function abrir(para: 'editor' | 'lista' | 'previa'): void {
  pilha.push(tela);
  tela = para;
  desenhar();
}
function voltar(): void {
  tela = pilha.pop() ?? 'inicio';
  desenhar();
}

const vazio = (titulo: string, texto: string, botao = '') =>
  `<div class="vazio"><h2 id="foco" tabindex="-1">${titulo}</h2><p>${texto}</p>${botao}</div>`;
const barra = (titulo: string, feito: number, total: number, extra = '') => `
  <div class="barra"><button class="link" data-ir="inicio">Sair</button><b>${titulo}</b>${extra}
  <progress value="${feito}" max="${Math.max(1, total)}" aria-label="Progresso"></progress></div>`;
const botaoDesfazer = (s: SessaoCards) => s.podeDesfazer ? '<button class="link" data-acao="desfazer">Desfazer</button>' : '<span></span>';

function estudarHtml(): string {
  const s = estudo!;
  if (!s.perguntas) {
    const corpo = s.cards.html();
    if (corpo) {
      const f = s.cards.fila();
      const faltam = f.vencidos.length + f.novos.length + f.aguardando.length;
      return barra(`${faltam === 1 ? 'Falta' : 'Faltam'} ${plural(faltam, 'card', 'cards')}`, s.cards.quantas, s.cards.quantas + faltam, botaoDesfazer(s.cards)) + corpo;
    }
    s.perguntas = new SessaoQuestoes(e, questoesDeHoje(e).fila);
  }
  const p = s.perguntas;
  if (p.atual) return barra(`Questão ${p.indice + 1} de ${p.total}`, p.indice, p.total, '<span></span>') + p.html();
  const partes = [
    s.cards.quantas ? plural(s.cards.quantas, 'card revisado', 'cards revisados') : '',
    p.feitas ? `${plural(p.acertos, 'acerto', 'acertos')} em ${plural(p.feitas, 'questão', 'questões')}` : '',
  ].filter(Boolean);
  return vazio('Feito por hoje', partes.length ? `${partes.join(' e ')}.` : 'Não havia nada na fila.', '<button class="principal" data-ir="inicio">Voltar ao início</button>');
}

function cardsHtml(): string {
  const f = cards.fila();
  return `<header class="topo linha"><h1>Cards</h1><span>${cards.podeDesfazer ? botaoDesfazer(cards) : '<button class="link" data-acao="abrir-lista" data-v="cards">Procurar</button>'}<button class="link" data-acao="novo" data-v="cards">Novo</button></span></header>
    ${filtrosHtml(e, filtros.cards, 'cards')}
    <p class="conta">${f.vencidos.length + f.aguardando.length} para revisar, ${plural(f.novos.length, 'novo', 'novos')} hoje</p>
    ${cards.html() || vazio('Nenhum card agora', 'Os próximos voltam no dia marcado. Para ver mais cards novos hoje, aumente o ritmo em Ajustes.')}`;
}

function questoesHtml(): string {
  return `<header class="topo linha"><h1>Questões</h1><span class="conta">${perguntas.atual ? `${perguntas.indice + 1} de ${perguntas.total}` : ''}</span></header>
    ${filtrosHtml(e, filtros.questoes, 'questoes')}
    ${perguntas.html() || (perguntas.total
      ? vazio('Fim da lista', `${plural(perguntas.acertos, 'acerto', 'acertos')} em ${plural(perguntas.feitas, 'questão respondida', 'questões respondidas')}.`, '<button class="principal" data-ir="questoes">Recomeçar</button>')
      : vazio('Nenhuma questão com esse filtro', 'Troque o filtro ou libere outro simulado em Ajustes.'))}`;
}

function telaHtml(): string {
  switch (tela) {
    case 'inicio': {
      const instalar = !__DEMO__ && ehIphone() && !instalado()
        ? '<p class="dica">Para usar sem internet: toque em Compartilhar e em <b>Adicionar à Tela de Início</b>.</p>'
        : '';
      return inicioHtml(e, { instalar });
    }
    case 'cards': return cardsHtml();
    case 'questoes': return questoesHtml();
    case 'simulado': return escolherHtml(e);
    case 'estatisticas': return estatisticasHtml(e);
    case 'ajustes': return ajustesHtml(e, { persistente, compartilha: !__DEMO__ });
    case 'estudar': return estudarHtml();
    case 'prova': return prova!.html();
    case 'resultado': return resultado!.html();
    case 'editor': return editor!.html();
    case 'lista': return lista!.html();
    case 'previa': return previaHtml(previa!);
  }
}

function desenhar(foco: string | false = 'foco'): void {
  alvo.innerHTML = telaHtml();
  const cheia = CHEIAS.includes(tela);
  alvo.className = `t-${tela} ${cheia ? 'cheia' : ''}`;
  document.body.classList.toggle('sem-abas', cheia);
  $('abas')!.hidden = cheia;
  $('abas')!.innerHTML = ABAS.map(([id, nome, icone]) =>
    `<button data-ir="${id}" ${tela === id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${icone}</svg>${nome}</button>`).join('');
  if (foco === false) return;
  const el = $(foco);
  if (foco === 'comentario') el?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  else scrollTo(0, 0);
  el?.focus({ preventScroll: true });
}

async function backup(como: 'arquivo' | 'copia'): Promise<void> {
  const texto = JSON.stringify(await exportar(e.db));
  if (como === 'copia') {
    await navigator.clipboard.writeText(texto);
  } else {
    const arquivo = new File([texto], `iffar-cards-backup-${diaLocal(new Date())}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo] }); // no iPhone, "Salvar em Arquivos"
    } else {
      const url = URL.createObjectURL(arquivo);
      Object.assign(document.createElement('a'), { href: url, download: arquivo.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  }
  e.ajustes = await gravarAjustes(e.db, { ultimoBackup: new Date().toISOString() });
  avisar(como === 'copia' ? 'Backup copiado. Cole em uma nota e guarde.' : 'Backup exportado.');
  desenhar(false);
}

async function conferir(texto: string): Promise<void> {
  const { pacote, erros } = lerImportacao(texto);
  previa = { ...(await prever(e.db, pacote)), erros };
  abrir('previa');
}

async function gravarImportacao(): Promise<void> {
  const r = await importar(e.db, previa!.pacote);
  previa = undefined;
  e = await carregar(e.db);
  avisar(`Importado: ${plural(r.novos, 'item novo', 'itens novos')}, ${plural(r.atualizados, 'atualizado', 'atualizados')}${r.historico ? `, ${plural(r.historico, 'registro de estudo', 'registros de estudo')}` : ''}.`);
  ir('ajustes');
}

async function concluirProva(): Promise<void> {
  const s = prova!.s;
  await entregar(e, s);
  prova = undefined;
  resultado = new Resultado(e, s);
  ir('resultado');
}

/** Roda a cada segundo e ao voltar para o app. Tempo esgotado entrega sozinho. */
async function conferirTempo(): Promise<void> {
  const s = e && simuladoAberto(e);
  if (!s) return;
  const falta = restante(s, new Date());
  document.querySelectorAll('[data-relogio]').forEach((x) => {
    x.textContent = relogio(falta);
    x.classList.toggle('acabando', falta < 600_000);
  });
  if (falta > 0) return;
  if (tela === 'prova') {
    await concluirProva();
    avisar('Tempo esgotado. O simulado foi entregue.');
    return;
  }
  await entregar(e, s);
  avisar(`O tempo do simulado acabou e ele foi entregue. <button class="link" data-acao="abrir-simulado" data-v="${esc(s.id)}">Ver resultado</button>`, true);
  if (tela === 'inicio' || tela === 'simulado') desenhar(false);
}

function sugestaoDeAssunto(tipo: Tipo): { mat: Materia; tema: string } | undefined {
  const f = filtros[tipo];
  if (editor && !editor.id && editor.tipo === tipo) return { mat: editor.campos.mat as Materia, tema: editor.campos.tema! };
  return f.mat && f.assunto ? { mat: f.mat, tema: f.assunto } : undefined;
}

async function salvarEditor(outro: boolean): Promise<void> {
  const falta = await editor!.salvar();
  if (falta) return avisar(falta);
  const { tipo } = editor!;
  avisar(tipo === 'cards' ? 'Card salvo.' : 'Questão salva.');
  if (!outro) return voltar();
  editor = new Editor(e, tipo, undefined, sugestaoDeAssunto(tipo));
  desenhar();
  focarCampo();
}
const focarCampo = () => document.querySelector<HTMLElement>('#editor textarea')?.focus({ preventScroll: true });

async function agir(acao: string, v: string): Promise<void> {
  const sc = tela === 'estudar' ? estudo!.cards : cards;
  const sq = tela === 'estudar' ? estudo!.perguntas : perguntas;
  switch (acao) {
    case 'estudar': return ir('estudar');
    case 'voltar': return voltar();
    case 'atualizar': return void aplicarAtualizacao?.();

    // Cards
    case 'virar': sc.verso = true; return desenhar();
    case 'nota': await sc.nota(Number(v) as Nota); return desenhar();
    case 'desfazer': await sc.desfazer(); return desenhar();
    case 'suspender': {
      const c = e.cards.get(v)!;
      await salvarCard(e, { ...c, suspenso: !c.suspenso });
      avisar(c.suspenso ? 'Card de volta à fila.' : 'Este card não aparece mais. Para trazer de volta, abra-o em Cards, Procurar.');
      return desenhar(tela === 'editor' ? false : 'foco');
    }

    // Questões, no treino e na prova
    case 'responder':
      if (tela === 'prova') { await prova!.responder(v as Letra); return desenhar(false); }
      await sq?.responder(v as Letra);
      return desenhar('comentario');
    case 'proxima': sq?.avancar(); return desenhar();
    case 'virar-card': {
      const q = e.porId.get(v);
      if (q) await salvarCard(e, cardDoErro(q, e.cards.values(), new Date()));
      avisar(`Card criado, volta amanhã. <button class="link" data-acao="editar" data-v="cards:${esc(idCardErro(v))}">Editar</button>`);
      return desenhar(false);
    }
    case 'treinar': {
      const [mat, assunto] = v.split('|') as [Materia, string];
      filtros.questoes = { mat, assunto, quais: '' };
      return ir('questoes');
    }

    // Simulado
    case 'comecar': prova = new Prova(e, await comecar(e, v)); return ir('prova');
    case 'continuar': {
      const s = simuladoAberto(e);
      if (!s) return ir('simulado');
      if (prova?.s !== s) prova = new Prova(e, s);
      return ir('prova');
    }
    case 'grade': prova!.naGrade = !prova!.naGrade; prova!.confirmar = false; return desenhar();
    case 'marcar': await prova!.marcar(); return desenhar(false);
    case 'ir-questao': tela === 'prova' ? prova!.ir(Number(v)) : resultado!.andar(Number(v)); return desenhar();
    case 'entregar': return concluirProva();
    case 'descartar': await apagarSimulado(e, prova!.s); prova = undefined; avisar('Simulado descartado.'); return ir('simulado');
    case 'abrir-simulado': {
      const s = e.simulados.find((x) => x.id === v);
      $('aviso')!.hidden = true;
      if (s) { resultado = new Resultado(e, s); ir('resultado'); }
      return;
    }
    case 'abrir-questao': resultado!.abrir(Number(v)); return desenhar();
    case 'rever': resultado!.reverErradas(); return desenhar();
    case 'ver-resultado': resultado!.indice = undefined; return desenhar();
    case 'cards-dos-erros': avisar(`${plural(await resultado!.cardsDosErros(), 'card criado', 'cards criados')}. Voltam amanhã.`); return desenhar(false);
    case 'apagar-simulado': await apagarSimulado(e, resultado!.s); avisar('Simulado apagado.'); return ir('estatisticas');

    // Confirmação em dois toques, na prova, no resultado e no editor
    case 'confirmar':
    case 'cancelar': {
      const alvoConf = tela === 'prova' ? prova! : tela === 'resultado' ? resultado! : editor!;
      alvoConf.confirmar = acao === 'confirmar';
      return desenhar(false);
    }

    // Edição
    case 'abrir-lista': lista = new Lista(e); if (v) lista.tipo = v as Tipo; return abrir('lista');
    case 'lista-tipo': lista!.tipo = v as Tipo; return desenhar(false);
    case 'novo': editor = new Editor(e, v as Tipo, undefined, sugestaoDeAssunto(v as Tipo)); abrir('editor'); return focarCampo();
    case 'editar': {
      const i = v.indexOf(':');
      $('aviso')!.hidden = true;
      editor = new Editor(e, v.slice(0, i) as Tipo, v.slice(i + 1));
      return abrir('editor');
    }
    case 'salvar': return salvarEditor(false);
    case 'salvar-outro': return salvarEditor(true);
    case 'excluir': await editor!.apagar(); avisar('Excluído.'); return voltar();

    // Importação e backup
    case 'colar': return conferir($<HTMLTextAreaElement>('colado')?.value ?? '');
    case 'importar': return gravarImportacao();
    case 'copiar-prompt': await navigator.clipboard.writeText(PROMPT_CARDS); return avisar('Prompt copiado. Cole no chat com o artigo no fim.');
    case 'exportar': return backup('arquivo');
    case 'copiar': return backup('copia');
    case 'passo': {
      const [campo, d] = v.split(':') as ['novosPorDia' | 'questoesPorDia', string];
      e.ajustes = await gravarAjustes(e.db, { [campo]: Math.min(100, Math.max(0, e.ajustes[campo] + Number(d))) });
      desenhar(false);
      document.querySelector<HTMLElement>(`[data-v="${v}"]`)?.focus({ preventScroll: true });
    }
  }
}

async function tentar(fazer: () => Promise<void> | void): Promise<void> {
  if (ocupado) return;
  ocupado = true;
  try {
    await fazer();
  } catch (erro) {
    if ((erro as Error).name !== 'AbortError') avisar(esc((erro as Error).message)); // AbortError: fechou o Compartilhar
  } finally {
    ocupado = false;
  }
}

document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-ir],[data-acao]');
  if ((ev.target as HTMLElement).closest('#aviso') && !b) $('aviso')!.hidden = true;
  if ((ev.target as HTMLElement).closest('.card details')) return; // abrir o texto-base não vira o card
  if (!b || !e || (b as HTMLButtonElement).disabled) return;
  if (!avisoFixo && !b.closest('#aviso')) $('aviso')!.hidden = true; // não cobre a próxima tela
  void tentar(() => b.dataset.ir ? ir(b.dataset.ir as Tela) : agir(b.dataset.acao!, b.dataset.v ?? ''));
});

document.addEventListener('submit', (ev) => ev.preventDefault());

document.addEventListener('input', (ev) => {
  const el = ev.target as HTMLInputElement;
  if (el.id === 'busca' && lista) {
    lista.termo = el.value;
    $('resultados')!.innerHTML = lista.resultados();
  }
  if (tela === 'editor' && el.dataset.campo) {
    editor!.mudar(el.dataset.campo, el.value);
    if (el.type === 'radio') {
      const { campo } = el.dataset;
      const y = scrollY;
      desenhar(false);
      scrollTo(0, y);
      document.querySelector<HTMLElement>(`[data-campo="${campo}"][value="${el.value}"]`)?.focus({ preventScroll: true });
    }
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target as HTMLInputElement & HTMLSelectElement;
  void tentar(async () => {
    if (el.id === 'arquivo' && el.files?.[0]) {
      const arquivo = el.files[0];
      el.value = '';
      return conferir(decodificar(await arquivo.arrayBuffer()));
    }
    if (el.dataset.fonte) {
      const g = new Set(e.ajustes.guardados);
      el.checked ? g.delete(el.dataset.fonte) : g.add(el.dataset.fonte);
      e.ajustes = await gravarAjustes(e.db, { guardados: [...g] });
    }
    if (el.dataset.filtro && (tela === 'cards' || tela === 'questoes')) {
      const f = filtros[tela];
      Object.assign(f, { [el.dataset.filtro]: el.value });
      if (el.dataset.filtro === 'mat') f.assunto = '';
      const id = el.id;
      ir(tela);
      $(id)?.focus({ preventScroll: true });
    }
  });
});

// Teclado, para estudar no computador.
document.addEventListener('keydown', (ev) => {
  if (!e || ev.metaKey || ev.ctrlKey || ev.altKey || /INPUT|SELECT|TEXTAREA|BUTTON|SUMMARY/.test((ev.target as HTMLElement).tagName)) return;
  const t = ev.key.toUpperCase();
  const clicar = (seletor: string) => {
    const b = document.querySelector<HTMLElement>(seletor);
    if (b) { ev.preventDefault(); b.click(); }
  };
  if (/^[1-4]$/.test(t)) clicar(`.nota.n${t}`);
  else if (/^[A-D]$/.test(t)) clicar(`.alt[data-v="${t}"]:not(:disabled)`);
  else if (t === 'ARROWLEFT') clicar('.tres > :first-child');
  else if (t === 'ARROWRIGHT') clicar('.tres > :last-child');
  else if (t === ' ' || t === 'ENTER') clicar('.rodape .principal');
});

/** Número no ícone, onde o sistema deixa sem pedir permissão. Só muda com o app aberto. */
function atualizarIcone(): void {
  const f = novaSessaoCards(e, filtroVazio()).fila();
  void navigator.setAppBadge?.(f.vencidos.length).catch(() => undefined);
}

// O app fica aberto por dias na tela inicial: ao voltar, refaz a conta do dia.
document.addEventListener('visibilitychange', () => {
  if (!e) return;
  if (document.hidden) return atualizarIcone();
  void tentar(conferirTempo);
  if (tela === 'inicio') desenhar(false);
});
setInterval(() => { if (!document.hidden) void tentar(conferirTempo); }, 1000);

let aplicarAtualizacao: (() => Promise<void>) | undefined;
async function registrar(): Promise<void> {
  if (__DEMO__) return;
  const { registerSW } = await import('virtual:pwa-register');
  aplicarAtualizacao = registerSW({
    onNeedRefresh: () => avisar('Há uma versão nova. <button class="link" data-acao="atualizar">Atualizar</button>', true),
    onOfflineReady: () => avisar('Pronto para usar sem internet.'),
  });
}

async function iniciar(): Promise<void> {
  const db = await abrirBanco();
  let falha: unknown;
  try {
    const r = await fetch('./dados.json');
    if (!r.ok) throw new Error(`dados.json: ${r.status}`);
    await sincronizarConteudo(db, (await r.json()) as Pacote);
  } catch (erro) {
    falha = erro;
  }
  e = await carregar(db);
  if (falha && !e.questoes.length) throw falha;
  if (!e.ajustes.inicio) e.ajustes = await gravarAjustes(db, { inicio: new Date().toISOString() });
  ir('inicio');
  await tentar(conferirTempo);
  persistente = await navigator.storage?.persist?.().catch(() => false);
  await registrar();
}

iniciar().catch((erro: Error) => {
  alvo.innerHTML = vazio('Não foi possível abrir', `${esc(erro.message)}. Feche e abra de novo; se você usa aba privada, abra em uma aba normal.`);
});
