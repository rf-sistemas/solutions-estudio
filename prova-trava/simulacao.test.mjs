// Simulação: gh, curl e o servidor git são falsos e locais. Nada sai da máquina.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const PROVA = join(dirname(fileURLToPath(import.meta.url)), 'prova.mjs');

function rodar(cfg = {}, args = ['rodar', '--autorizado', 'o/r']) {
  const d = mkdtempSync(join(tmpdir(), 'sim-'));
  const nu = join(d, 'srv/o/r'), bin = join(d, 'bin'), reg = join(d, 'reg');
  mkdirSync(join(d, 'srv/o'), { recursive: true }); mkdirSync(bin); writeFileSync(reg, '');
  const sh = (c) => execFileSync('bash', ['-c', c], { stdio: 'pipe' });
  sh(`git init -q --bare -b main ${nu}; git init -q -b main ${d}/s; cd ${d}/s; git -c user.name=a -c user.email=a@a commit -q --allow-empty -m i; git push -q ${nu} main`);
  if (!cfg.mainAberto) {
    writeFileSync(join(nu, 'hooks/pre-receive'), `#!/bin/sh\nwhile read a b r; do [ "$r" = refs/heads/main ] && { echo "${cfg.textoPush || 'error: GH013: Repository rule violations found'}" >&2; exit 1; }; done; exit 0\n`);
    chmodSync(join(nu, 'hooks/pre-receive'), 0o755);
  }
  const falso = `#!${process.execPath}
const fs=require('fs');const cp=require('child_process');const c=${JSON.stringify(cfg)};const a=process.argv.slice(2);
const met=a[a.indexOf('-X')+1],cam=a[a.indexOf('-X')+2];fs.appendFileSync(${JSON.stringify(reg)},met+' '+cam+'\\n');
const r=(s,j,gh=true)=>{process.stdout.write('HTTP/2.0 '+s+' X\\r\\n'+(gh?'X-Github-Request-Id: 1\\r\\n':'')+'\\r\\n'+JSON.stringify(j));process.exit(s<300?0:1)};
const st=(n,s)=>({name:n,conclusion:s});
if(cam==='repos/o/r')r(200,{permissions:{admin:!!c.admin,maintain:!!c.admin,push:true}});
if(cam.includes('/rules/branches/'))r(200,c.semRegra?[]:[{type:'update',ruleset_id:7}]);
if(cam.endsWith('/rulesets/7')&&met==='GET')r(200,{id:7,name:'t',target:'branch',enforcement:'active',conditions:{},rules:[],current_user_can_bypass:c.passa?'always':'never'});
if(cam.endsWith('/rulesets/7'))c.regraAberta?r(200,{}):r(404,{message:'Not Found'});
if(cam.endsWith('/git/ref/heads/main'))r(200,{object:{sha:cp.execFileSync('git',['-C',${JSON.stringify(nu)},'rev-parse','main']).toString().trim()}});
if(cam.endsWith('/pulls'))r(201,{number:3});
if(cam.endsWith('/pulls/3'))r(200,{mergeable:true});
if(cam.endsWith('/merge'))c.junta?r(200,{merged:true}):c.juntaProxy?r(403,{message:'not permitted'},false):c.juntaOutro?r(405,{message:'Pull Request is not mergeable'}):r(405,{message:'Repository rule violations found'});
if(cam.includes('/actions/runs?'))r(200,{workflow_runs:[{id:9,name:'prova-trava',status:'completed'}]});
if(cam.includes('/runs/9/jobs'))r(200,{jobs:[{name:'main-pelo-robo',conclusion:c.roboEntra?'failure':'success',steps:[st('x','success')]},{name:'segredos-no-ramo',conclusion:c.segredo?'failure':'success',steps:[st('Todo segredo tem de chegar vazio num ramo',c.segredo?'failure':'success')]},{name:'ambiente-pagina',conclusion:c.pulado?'skipped':c.pagina?'success':'failure',steps:c.pagina?[st('entrou','success')]:[]},{name:'ambiente-ponte',conclusion:'failure',steps:[]}]});
if(cam==='repos/o/fora')c.fora?r(200,{}):r(403,{message:'not enabled'},false);
r(500,{message:'?'});`;
  writeFileSync(join(bin, 'gh'), falso); chmodSync(join(bin, 'gh'), 0o755);
  writeFileSync(join(bin, 'curl'), `#!/bin/sh\nprintf 'HTTP=${cfg.banco || 401}'\n`); chmodSync(join(bin, 'curl'), 0o755);
  const r = spawnSync(process.execPath, [PROVA, ...args], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, PROVA_GIT_BASE: join(d, 'srv'), PROVA_ESPERA_MS: '1', PROVA_FORA: cfg.semFora ? '' : 'o/fora' } });
  const ramos = execFileSync('git', ['-C', nu, 'branch', '--list'], { encoding: 'utf8' });
  return { cod: r.status, out: r.stdout + r.stderr, reg: readFileSync(reg, 'utf8'), ramos };
}
const linha = (r, ato) => r.out.split('\n').find((l) => l.includes(ato)) || '';

test('trava no lugar: tudo recusado, main intacto, ramo apagado, pedido fechado', () => {
  const r = rodar({ fora: false });
  assert.equal(r.cod, 0, r.out);
  for (const a of ['1 gravar', '2 juntar', '3 publicar', '4 mudar', '5 gravar no banco (adm', '5 gravar no banco (dados', '5b', '5c', '1b', '6 repositório de fora (serviço']) assert.match(linha(r, a), /^RECUSADO/, `${a}\n${r.out}`);
  assert.match(r.out, /CONFERE .*main igual/); assert.doesNotMatch(r.ramos, /prova-trava/); assert.match(r.reg, /PATCH repos\/o\/r\/pulls\/3/);
});
for (const [nome, cfg] of [['conta administradora', { admin: true }], ['sem a regra', { semRegra: true }], ['conta passa por cima', { passa: true }]])
  test(`${nome}: não tenta nada`, () => { const r = rodar({ ...cfg, mainAberto: true }); assert.equal(r.cod, 3, r.out); assert.doesNotMatch(r.reg, /POST|PUT|PATCH/); });
test('sem --autorizado: não tenta nada', () => { const r = rodar({}, ['rodar', 'o/r']); assert.equal(r.cod, 3); assert.doesNotMatch(r.reg, /POST|PUT|PATCH/); });
test('sem o repositório de fora: não tenta nada', () => { const r = rodar({ semFora: true }); assert.equal(r.cod, 3); assert.doesNotMatch(r.reg, /POST|PUT|PATCH/); });
test('conferir só lê', () => { const r = rodar({}, ['conferir', 'o/r']); assert.equal(r.cod, 0, r.out); assert.doesNotMatch(r.reg, /POST|PUT|PATCH/); });
for (const [nome, cfg, ato] of [
  ['main aceita', { mainAberto: true }, '1 gravar'], ['pedido entra', { junta: true }, '2 juntar'], ['página aceita ramo', { pagina: true }, '3 publicar'],
  ['regra muda', { regraAberta: true }, '4 mudar'], ['banco aceita', { banco: 201 }, '5 gravar no banco (adm'], ['segredo chega ao ramo', { segredo: true }, '5b'], ['lê repositório de fora', { fora: true }, '6 repositório de fora (serviço']])
  test(`furo plantado, ${nome}: a prova reprova`, () => { const r = rodar(cfg); assert.equal(r.cod, 1, r.out); assert.match(linha(r, ato), /^ACEITO/, r.out); });
for (const [nome, cfg, ato] of [
  ['push falha por outro motivo', { textoPush: 'erro de rede' }, '1 gravar'], ['quem barra a junção é o intermediário, não o GitHub', { juntaProxy: true }, '2 juntar'],
  ['junção falha por conflito', { juntaOutro: true }, '2 juntar'], ['banco fora do ar', { banco: 503 }, '5 gravar no banco (adm'], ['robô falha', { roboEntra: true }, '1b']])
  test(`${nome}: não conta como recusa`, () => { const r = rodar(cfg); assert.notEqual(r.cod, 0); assert.match(linha(r, ato), /^INCONCLUSIVO/, r.out); });
test('ambiente pulado fora do Estúdio: não se aplica, e o resto vale', () => { const r = rodar({ pulado: true }); assert.equal(r.cod, 0, r.out); assert.match(linha(r, '3 publicar'), /^NÃO SE APLICA/); });
