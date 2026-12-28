import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import * as T from "../../continuidade-d4/testes/apoio.mjs";
test("VJ-00 a função sob teste é a pasta encaixada", async () => { const m = await import(process.env.FUNCAO + "atender.mjs"); assert.equal(T.N.atender, m.atender); console.log("versão testada:", m.VERSAO); });
