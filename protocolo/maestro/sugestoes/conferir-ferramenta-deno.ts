import { z } from "npm:zod@3.25.76";
import { registrarMaestroSugestoes, LEITURAS } from "./ferramenta.ts";
const leitura = JSON.parse(await Deno.readTextFile(Deno.env.get("LEITURA")!)).rpc;
const chamadas: string[] = [];
const rpc = async (fn: string, a: any) => { chamadas.push(fn + ":" + (a.op ?? a.p_acao));
  return ({ "pts_central:painel": leitura["pts_central:painel{dias:14}"], "pts_central_janela:situacao": leitura["pts_central_janela:situacao"],
    "pts_hml_joana:listar": leitura["pts_hml_joana:listar"], "pts_hml_joana:decisoes": leitura["pts_hml_joana:decisoes"] } as any)[fn + ":" + (a.op ?? a.p_acao)]; };
let fn: any, escrita: any; registrarMaestroSugestoes((n, d, s, f, e) => { fn = f; escrita = e; }, rpc, z);
const r: any = await fn({});
console.log(JSON.stringify({ escrita: escrita ?? false, chamadas, resumo: r.resumo, falhas: r.fontes_nao_lidas, sug: r.sugestoes.length, LEITURAS: LEITURAS.length }));
