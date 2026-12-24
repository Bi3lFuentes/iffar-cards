import { PROVA } from './tipos.ts';

export const inicioDoDia = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const somarDias = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Dia no fuso do aparelho, "2026-12-24". */
export const diaLocal = (d: Date | string): string => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const diaDaProva = (): Date => new Date(PROVA.ano, PROVA.mes - 1, PROVA.dia);
/** Dias de calendário entre hoje e a prova; arredonda por causa de horário de verão. */
export const diasAteProva = (agora: Date): number =>
  Math.round((diaDaProva().getTime() - inicioDoDia(agora).getTime()) / 86_400_000);
