import { data, interpretar } from "../busca-memoria.ts";
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(JSON.stringify(a) + " != " + JSON.stringify(b)); };
Deno.test("I-01 datas: ano, mês, dia; fim do período; inválidas", () => {
  eq(data("2024", false), "2024-01-01"); eq(data("2024", true), "2024-12-31"); eq(data("2024-02", true), "2024-02-29"); eq(data("2025-02", true), "2025-02-28");
  eq(data("2024-13", false), null); eq(data("2024-02-30", false), null); eq(data("ontem", false), null);
});
Deno.test("I-02 sem marca não é busca (documentos continuam iguais)", () => { eq(interpretar("arquitetura-atual"), null); eq(interpretar("ordem-001"), null); eq(interpretar("busca sem colchete"), null); });
Deno.test("I-03 [busca] com filtros e aspas", () => {
  eq(interpretar('[busca] fotos "Dr Valdemir" projeto:MR desde:2024 ate:2024-06 pessoa:Vinicius fonte:conversa,memoria vigentes pagina:2'),
     { op: "buscar", p: { projeto: "mr", desde: "2024-01-01", ate: "2024-06-30", pessoa: "Vinicius", fontes: ["conversa", "memoria"], pagina: 2, situacao: "vigentes", consulta: "fotos Dr Valdemir", limite: 10 } });
});
Deno.test("I-04 registro, linha e memória; erros claros", () => {
  eq(interpretar("[registro] memoria:81"), { op: "registro", p: { fonte: "memoria", ref: "81" } });
  eq(interpretar("[registro] conversa:DEM-20250310-AAAA1111#12"), { op: "registro", p: { fonte: "conversa", ref: "DEM-20250310-AAAA1111#12" } });
  eq((interpretar("[linha] maestro") as any).op, "linha_do_tempo"); eq((interpretar("[Memória] pagina:3") as any).p.pagina, 3);
  eq("erro" in (interpretar("[registro] 81") as any), true); eq("erro" in (interpretar("[busca]") as any), true); eq("erro" in (interpretar("[busca] x fonte:email") as any), true);
});
