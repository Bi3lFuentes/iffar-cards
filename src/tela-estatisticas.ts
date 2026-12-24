import { NOME_MATERIA } from './assuntos.ts';
import { ehNovo } from './agenda.ts';
import type { Estado } from './estado.ts';
import { MINIMO_RESPOSTAS, porcento, resumir, type LinhaAssunto } from './estatisticas.ts';
import { esc } from './html.ts';
import { corrigir } from './simulado.ts';
import { MATERIAS } from './tipos.ts';

export function estatisticasHtml(e: Estado): string {
  const r = resumir(e.questoes, e.respostas);
  const topo = '<header class="topo"><h1 id="foco" tabindex="-1">Estatísticas</h1></header>';
  const feitos = e.simulados.filter((s) => s.fim).reverse();
  if (!r.materias.size && !feitos.length) {
    return `${topo}<div class="vazio"><h2>Ainda sem respostas</h2><p>Responda algumas questões para ver onde você mais erra.</p><button class="principal" data-ir="questoes">Ir para as questões</button></div>`;
  }
  const vistos = [...e.cards.values()].filter((c) => !ehNovo(c)).length;
  return `${topo}
    <dl class="materias">${MATERIAS.map((m) => {
      const t = r.materias.get(m);
      return `<div><dt>${m === 'POR' ? 'Português' : NOME_MATERIA[m]}</dt><dd>${t ? `${porcento(t)}%` : '–'}</dd><small>${t ? `${t.certas} de ${t.total}` : 'sem respostas'}</small></div>`;
    }).join('')}</dl>
    <p class="conta">Cards já vistos: ${vistos} de ${e.cards.size}</p>
    <section><h2>Onde você mais erra</h2>
      ${r.ranking.length ? r.ranking.map(linhaHtml).join('') : `<p class="nota-texto">Um assunto entra aqui com ${MINIMO_RESPOSTAS} respostas.</p>`}
      ${r.poucas.length ? `<p class="nota-texto">Com menos de ${MINIMO_RESPOSTAS} respostas: ${r.poucas.map((l) => esc(l.assunto)).join(', ')}.</p>` : ''}
    </section>
    <section><h2>Simulados</h2>
      ${feitos.length ? `<ul class="lista">${feitos.map((s) => {
        const c = corrigir(s, e.porId);
        return `<li><button class="linha simulado" data-acao="abrir-simulado" data-v="${esc(s.id)}">
          <span><b>${esc(s.titulo ?? 'Simulado')}</b><small>${new Date(s.fim!).toLocaleDateString('pt-BR')}, ${c.aprovado ? 'aprovado' : 'reprovado'}</small></span>
          <span class="barra-nota" aria-hidden="true"><i style="width:${c.nota}%"></i></span><b class="numero">${c.nota}</b></button></li>`;
      }).join('')}</ul><p class="nota-texto">O traço na barra marca os 50 pontos da aprovação.</p>` : '<p class="nota-texto">Nenhum simulado entregue ainda.</p>'}
    </section>`;
}

function linhaHtml(l: LinhaAssunto): string {
  return `<details class="assunto"><summary>
      <span><b>${esc(l.assunto)}</b><small>${NOME_MATERIA[l.mat]}, ${l.certas} de ${l.total}</small></span><b class="numero">${porcento(l)}%</b>
      <span class="medida" aria-hidden="true"><i style="width:${porcento(l)}%"></i></span></summary>
    <ul class="temas">${l.temas.map((t) => `<li><span>${esc(t.tema)}</span><span>${t.certas} de ${t.total}</span></li>`).join('')}</ul>
    <button class="secundario" data-acao="treinar" data-v="${l.mat}|${esc(l.assunto)}">Treinar este assunto</button></details>`;
}
