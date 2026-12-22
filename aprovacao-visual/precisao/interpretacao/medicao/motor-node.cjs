// O mesmo motor de texto da página, aberto no Node para os testes.
const { gunzipSync } = require("node:zlib"), { readFileSync } = require("node:fs"), { join } = require("node:path"), T = join(__dirname, "../terceiros");
module.exports.motorNode = async () => require("../motor-texto.js").montar(require(join(T, "tesseract-core-simd-lstm.wasm.js")), gunzipSync(readFileSync(join(T, "por.traineddata.gz"))));
