import DOMPurify from 'dompurify';
import { marked } from 'marked';

const MAPA: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => MAPA[c]!);

const cache = new Map<string, string>();
const lembrar = (chave: string, fazer: () => string): string => {
  const pronto = cache.get(chave);
  if (pronto !== undefined) return pronto;
  const html = DOMPurify.sanitize(fazer(), { FORBID_TAGS: ['style', 'form', 'input', 'button'], FORBID_ATTR: ['style', 'id'] });
  cache.set(chave, html);
  return html;
};
/** Blocos: enunciado, comentário, texto-base. */
export const md = (s: string): string => lembrar(`b${s}`, () => marked.parse(s, { async: false }));
/** Uma linha só: alternativas. */
export const mdLinha = (s: string): string => lembrar(`l${s}`, () => marked.parseInline(s, { async: false }));

export const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;
