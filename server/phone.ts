// Telefone de Moçambique (contas): aceita "84 123 4567", "841234567", "+258 84…", "258…", "00258…".
// Devolve E.164 "+2588XXXXXXXX" (82–87: Vodacom, Tmcel, Movitel) ou null. Espelha toE164/mzPhone do frontend.
export function mzMobile(raw: string): string | null {
  const d = raw.replace(/\D/g, '').replace(/^00/, '');
  const m = d.match(/^(?:258)?(8[2-7]\d{7})$/);
  return m ? '+258' + m[1] : null;
}
/** BI moçambicano: 12 algarismos + 1 letra (sem espaços, maiúsculas). */
export const normBi = (v: string) => v.replace(/\s+/g, '').toUpperCase();
export const BI_RE = /^\d{12}[A-Z]$/;
