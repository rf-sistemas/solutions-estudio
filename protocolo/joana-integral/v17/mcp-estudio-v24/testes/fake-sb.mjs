import http from "node:http";
const MODO=process.env.MODO||"joana"; const ch=[];
http.createServer((q,r)=>{let b="";q.on("data",c=>b+=c);q.on("end",()=>{
 const u=q.url, send=(s,o,h={})=>{r.writeHead(s,{"content-type":"application/json",...h});r.end(o===undefined?"":JSON.stringify(o));};
 if(u==="/_ch") return send(200,ch);
 const corpo=b?JSON.parse(b):null;
 if(u.startsWith("/auth/v1/user")) return send(200,{id:"00000000-0000-0000-0000-000000000a0a",aud:"authenticated",role:"authenticated"});
 if(u.startsWith("/rest/v1/mcp_acessos")) return send(200,{ativo:true,papel:MODO==="renato"?"renato":"joana"});
 if(u.startsWith("/rest/v1/mcp_log")){ if(q.method==="HEAD") return send(200,undefined,{"content-range":"*/0"}); ch.push({log:corpo}); return send(201,[]); }
 if(u.startsWith("/rest/v1/mcp_propostas")){ if(q.method==="POST"){ch.push({mcp_propostas:corpo}); return send(201,{id:99});} return send(200,[]); }
 if(u.startsWith("/rest/v1/rpc/joana_memoria_mcp")){ ch.push({rpc:corpo});
   if(MODO==="limite" && corpo.op==="propor") return send(200,{status:429,erro:"limite de 30 propostas por hora"});
   if(corpo.op==="ler") return send(200,{status:200,itens:[{escopo:"global",tipo:"regra",texto:"a"}],pendentes:1,regra:"x"});
   if(corpo.op==="propor") return send(200,{status:200,id:501,situacao:"pendente"});
   if(corpo.op==="transferir") return send(200,{status:200,lote:7,itens:2});
   return send(200,{status:200,itens:[]}); }
 if(u.startsWith("/rest/v1/rpc/joana_integral_painel")) return send(200,{status:200,regras:[]});
 return send(200,[]);
});}).listen(54399);
