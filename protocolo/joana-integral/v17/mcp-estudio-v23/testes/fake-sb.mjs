import http from "node:http";
const MODO=process.env.MODO||"joana", UID="00000000-0000-0000-0000-000000000a0a";
const chamadas=[];
http.createServer((q,r)=>{let b="";q.on("data",c=>b+=c);q.on("end",()=>{
 const u=q.url, send=(s,o,h={})=>{r.writeHead(s,{"content-type":"application/json",...h});r.end(o===undefined?"":JSON.stringify(o));};
 if(u==="/_chamadas") return send(200,chamadas);
 if(u.startsWith("/rest/v1/rpc/")) chamadas.push({rpc:u.slice(13).split("?")[0],corpo:b?JSON.parse(b):null});
 if(u.startsWith("/auth/v1/user")) return send(200,{id:UID,aud:"authenticated",role:"authenticated"});
 if(u.startsWith("/rest/v1/mcp_acessos")) return send(200,{ativo:true,papel:MODO==="renato"?"renato":"joana"});
 if(u.startsWith("/rest/v1/mcp_log")) return q.method==="HEAD"?send(200,undefined,{"content-range":"*/0"}):send(201,[]);
 if(u.startsWith("/rest/v1/rpc/joana_memoria_mcp")){ if(MODO==="falha") return send(500,{message:"boom"});
   const n=MODO==="grande"?300:2; const itens=Array.from({length:n},(_,i)=>({id:i+1,escopo:"global",tipo:"regra",texto:"item "+(i+1)+" "+"x".repeat(MODO==="grande"?190:10),origem:"manual",em:"2026-12-22"}));
   return send(200,{status:200,itens,pendentes:3,regra:"Memória única"}); }
 if(u.startsWith("/rest/v1/rpc/joana_integral_painel")){ if(MODO==="falha") return send(500,{message:"boom"}); return send(200,{status:200,regras:[{codigo:"R1"}],maestro:{por_estado:{aberta:2}}}); }
 if(u.startsWith("/rest/v1/rpc/estudio_custo")) return send(200,{usd:0});
 return send(200,[]);
});}).listen(54399);
