// D4 · Demanda nº 20 · segurança final (v4, B-1) — cadastro FICTÍCIO assinado, aplicado DEPOIS da proposta, só no Postgres descartável.
// Substitui 20_acessos_ficticios.sql (v3, texto "renato.couto" sem passkey). Imprime o SQL; a assinatura é da passkey FICTÍCIA de teste.
// Ana (dono), Bruno e Carla (desenvolvimento) só no projeto 'teste'. Ninguém em 'demo-cliente'. Ciência só para 'teste'.
// Uso: node joana-estudio-d4/testes/apoio/acessos-ficticios.mjs | psql -d d4
import { pAcesso, pCiencia } from "./assinar.mjs";
const q = (o) => JSON.stringify(o).replaceAll("$j$", "");
const sel = (op, p) => "select public.estudio_joana('" + op + "', $j$" + q(p) + "$j$::jsonb);";
const linhas = [["00000000-0000-4000-a000-00000000a001", "dono"], ["00000000-0000-4000-a000-00000000b002", "desenvolvimento"],
  ["00000000-0000-4000-a000-00000000c003", "desenvolvimento"]].map(([pessoa, papel]) => sel("autorizar_acesso", pAcesso("teste", pessoa, papel)));
linhas.push(sel("registrar_ciencia", pCiencia("teste")));
process.stdout.write("-- gerado por acessos-ficticios.mjs (passkey FICTÍCIA de teste)\n" + linhas.join("\n") + "\n");
