// mascarar.ts — exibição parcial do CNPJ (numérico ou alfanumérico) para telas e relatórios.
// Mostra só as 2 primeiras posições e os 2 dígitos verificadores: 24.916.554/0001-00 → 24.***.***/****-00.
import { formatarCnpj } from "./cnpj.ts";

/** CNPJ mascarado, ou null se o CNPJ não for válido (nunca mascara um número errado como se fosse certo) */
export function mascararCnpj(cnpj: string): string | null {
  const f = formatarCnpj(cnpj);
  if (f === null) return null;
  return f.slice(0, 2) + f.slice(2, 15).replace(/[0-9A-Z]/g, "*") + f.slice(15);
}
