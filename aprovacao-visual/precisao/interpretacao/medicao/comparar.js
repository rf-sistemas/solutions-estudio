/* Comparador da medição. NÃO usa nada do produto: se usasse a mesma limpeza, um defeito dela passaria como acerto (foi o que escondeu a perda do sinal de menos). Sinal, vírgula, ponto e símbolo contam. */
const simples = (t) => String(t).replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
module.exports = { simples, mesmo: (a, b) => simples(a) === simples(b) };
