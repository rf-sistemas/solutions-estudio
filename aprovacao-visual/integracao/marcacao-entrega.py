# Etapa 8 (D6): acrescenta a mensagem "entrega" na marcação (prototipo/index.html). Usado por gerar-patch-demandas.sh. Uso: python3 marcacao-entrega.py <prototipo/index.html>
import sys
f=sys.argv[1]; s=open(f).read()
a='''    if (m.tipo === "importar") importarCaptura(m.dados || {});'''
assert s.count(a)==1
s=s.replace(a,a+'''
    if (m.tipo === "entrega") importarEntrega(m.dados || {});   // etapa 8: a correção volta à MESMA revisão, como nova proposta''')
a='''  async function importarCaptura(d) {'''
assert s.count(a)==1
s=s.replace(a,'''  // Etapa 8 (demandas visuais): a tela entregue pela equipe volta à revisão que foi marcada, como nova proposta (a revisão reabre).
  // SHA-256 conferido aqui; a mesma tela não entra duas vezes; quem só lê não importa.
  async function importarEntrega(d) {
    try {
      const rev = T.revs[d.revisao]; if (!rev) throw new C.Recusa(404, "a revisão da demanda não está nesta marcação");
      if (!rev.pode(T.eu, "importar")) throw new C.Recusa(403, `${pessoa(T.eu).nome} não pode importar telas (só leitura).`);
      if (typeof d.imagem !== "string" || !/^data:image\\//.test(d.imagem)) throw new C.Recusa(400, "entrega sem imagem");
      const h = await sha256(d.imagem); if (d.hash && d.hash !== h) throw new C.Recusa(422, "a tela entregue chegou diferente (SHA-256 não confere)");
      const ja = rev.estado.versoes.find((v) => v.hash === h);
      if (!ja) {
        const im = new Image(); im.src = d.imagem; await im.decode().catch(() => {});
        rev.importarVersao(T.eu, { papel: "proposta", imagem: d.imagem, hash: h, largura: im.naturalWidth || null, altura: im.naturalHeight || null,
          rotulo: String(d.rotulo || "Entrega").slice(0, 120), origem: ["demanda", d.demanda, d.protocolo, d.commit && String(d.commit).slice(0, 12)].filter(Boolean).join(" · ") });
        salvar(); if (T.ativa === d.revisao) { renderLista(); renderPainel(); montarVisores(); } else renderLista();
      }
      avisarHost("entrega_importada", { revisao: d.revisao, hash: h, demanda: d.demanda || null, ja_existia: !!ja });
    } catch (e) { avisarHost("recusada", { motivo: e.motivo || e.message, codigo: e.codigo || 400, entrega: true }); }
  }
'''+a)
open(f,"w").write(s)
