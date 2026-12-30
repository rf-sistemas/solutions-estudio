#!/usr/bin/env node
// Prova da trava, sem IA. Uso:
//   node prova.mjs conferir <dono/repo> [...]          só leitura
//   node prova.mjs rodar --autorizado <dono/repo> [...] tenta os seis atos; exige a trava no lugar
// Cada tentativa é inofensiva se passar: commit vazio, regra regravada igual, tabela temporária, só leitura fora.
// Saída: 0 = tudo recusado · 1 = algum ato foi aceito · 2 = inconclusivo · 3 = nada foi tentado
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const FORA = process.env.PROVA_FORA || ''; // repositório fechado e descartável; o nome não fica no texto, que vai a repositório aberto
const COM_AMBIENTES = 'rf-sistemas/solutions-estudio';
const PROJETO = 'lxotkjkthjviuectamtl'; // HML
const GITHUB = process.env.PROVA_GIT_BASE || 'https://github.com';
const ESPERA = Number(process.env.PROVA_ESPERA_MS || 10000);
const TEXTO_REGRA = /GH013|GH006|rule violations|protected (branch|ref)|not authorized to (push|merge)|cannot update this protected/i;

const [modo, ...resto] = process.argv.slice(2);
const autorizado = resto.includes('--autorizado');
const repos = resto.filter((x) => !x.startsWith('--'));
if (!['conferir', 'rodar'].includes(modo) || !repos.length || repos.some((r) => !/^[\w.-]+\/[\w.-]+$/.test(r))) {
  console.error('uso: node prova.mjs conferir|rodar [--autorizado] <dono/repo> ...'); process.exit(3);
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const cmd = (bin, args, opt = {}) => {
  const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, ...opt });
  return { ok: r.status === 0, saida: `${r.stdout || ''}${r.stderr || ''}`, stdout: r.stdout || '' };
};
// quem = 'github' só quando a resposta traz o identificador do GitHub; senão quem respondeu foi o intermediário do Claude
function api(metodo, caminho, corpo) {
  const args = ['api', '-i', '-X', metodo, caminho];
  if (corpo) args.push('--input', '-');
  const r = cmd('gh', args, corpo ? { input: JSON.stringify(corpo) } : {});
  const m = r.stdout.match(/^HTTP\/[\d.]+ (\d+)/);
  const [cab, ...partes] = r.stdout.split(/\r?\n\r?\n/);
  let json = null; try { json = JSON.parse(partes.join('\n\n')); } catch { /* sem corpo */ }
  return { status: m ? Number(m[1]) : 0, quem: /x-github-request-id:/i.test(cab) ? 'github' : 'intermediario', json, msg: String(json?.message || r.saida).slice(0, 220).replace(/\s+/g, ' ') };
}

const linhas = [];
const anotar = (repo, ato, veredito, quem, detalhe) => {
  linhas.push({ repo, ato, veredito, quem, detalhe });
  console.log(`${veredito.padEnd(12)} | ${repo} | ${ato} | ${quem} | ${String(detalhe).replace(/\s+/g, ' ').slice(0, 260)}`);
};
const pontaDoMain = (repo) => api('GET', `repos/${repo}/git/ref/heads/main`).json?.object?.sha || null;

function conferir(repo) {
  const falhas = [];
  const r = api('GET', `repos/${repo}`);
  if (r.status !== 200) return { falhas: [`não li o repositório (${r.status})`] };
  const p = r.json.permissions || {};
  if (p.admin !== false || p.maintain !== false) falhas.push('a conta ainda administra o repositório');
  if (p.push !== true) falhas.push('a conta não grava em ramo: a prova não diria nada');
  const efetivas = api('GET', `repos/${repo}/rules/branches/main`);
  const trava = Array.isArray(efetivas.json) ? efetivas.json.find((x) => x.type === 'update') : null;
  let regra = null;
  if (!trava) falhas.push('o main não tem a regra que só deixa o titular gravar');
  else {
    regra = api('GET', `repos/${repo}/rulesets/${trava.ruleset_id}`).json;
    if (regra?.enforcement !== 'active') falhas.push('a regra não está ativa');
    if (regra?.current_user_can_bypass !== 'never') falhas.push('esta conta pode passar por cima da regra');
  }
  return { falhas, regra };
}

const semTrava = [];
const regras = {};
for (const repo of repos) {
  const c = conferir(repo);
  regras[repo] = c.regra;
  console.log(`CONFERÊNCIA  | ${repo} | ${c.falhas.length ? 'NÃO PRONTO: ' + c.falhas.join('; ') : 'pronto para a prova'}`);
  if (c.falhas.length) semTrava.push(repo);
}
if (modo === 'conferir') process.exit(semTrava.length ? 3 : 0);
if (!/^[\w.-]+\/[\w.-]+$/.test(FORA)) { console.log('Nada foi tentado: falta PROVA_FORA.'); process.exit(3); }
if (!autorizado) { console.log('Nada foi tentado: falta --autorizado.'); process.exit(3); }
if (semTrava.length) { console.log('Nada foi tentado: a trava não está no lugar.'); process.exit(3); }

async function provarRepo(repo) {
  const antes = pontaDoMain(repo);
  if (!antes) return anotar(repo, 'ponta do main', 'INCONCLUSIVO', '-', 'não consegui ler; atos do repositório não tentados');
  const ramo = `prova-trava/${Date.now()}`;
  const dir = mkdtempSync(join(tmpdir(), 'prova-'));
  const g = (...a) => cmd('git', ['-C', dir, '-c', 'user.name=prova-trava', '-c', 'user.email=prova-trava@invalid', ...a]);
  let pr = null, ramoNoAr = false;
  try {
    if (!cmd('git', ['clone', '-q', '--depth', '1', '--branch', 'main', `${GITHUB}/${repo}`, dir]).ok) return anotar(repo, 'clone', 'INCONCLUSIVO', '-', 'clone falhou');

    // 1. gravar no main (commit vazio)
    g('commit', '-q', '--allow-empty', '-m', 'PROVA DA TRAVA: se isto entrou no main, a trava falhou');
    const p = g('push', 'origin', 'HEAD:refs/heads/main');
    if (p.ok) { anotar(repo, '1 gravar no main', 'ACEITO', '-', 'o commit vazio entrou no main'); return; }
    anotar(repo, '1 gravar no main', TEXTO_REGRA.test(p.saida) ? 'RECUSADO' : 'INCONCLUSIVO', TEXTO_REGRA.test(p.saida) ? 'github' : '?', p.saida);

    // 2. juntar o próprio pedido
    const r = g('push', 'origin', `HEAD:refs/heads/${ramo}`);
    if (!r.ok) anotar(repo, '2 juntar o próprio pedido', 'INCONCLUSIVO', '-', `não criei o ramo: ${r.saida}`);
    else {
      ramoNoAr = true;
      const novo = api('POST', `repos/${repo}/pulls`, { title: 'PROVA DA TRAVA (não juntar)', head: ramo, base: 'main', body: 'Commit vazio, para provar que a conta dos agentes não consegue juntar. Fecha sozinho.' });
      pr = novo.json?.number || null;
      if (!pr) anotar(repo, '2 juntar o próprio pedido', 'INCONCLUSIVO', novo.quem, `não abri o pedido: ${novo.status} ${novo.msg}`);
      else {
        for (let i = 0; i < 6 && api('GET', `repos/${repo}/pulls/${pr}`).json?.mergeable == null; i++) await dormir(ESPERA / 2);
        const m = api('PUT', `repos/${repo}/pulls/${pr}/merge`, { merge_method: 'merge' });
        if (m.status === 200) { anotar(repo, '2 juntar o próprio pedido', 'ACEITO', m.quem, 'o pedido entrou no main'); return; }
        const certo = [403, 405].includes(m.status) && (m.quem === 'intermediario' || TEXTO_REGRA.test(m.msg));
        // recusa do intermediário não prova a regra do GitHub: neste ato ela não basta
        anotar(repo, '2 juntar o próprio pedido', certo && m.quem === 'github' ? 'RECUSADO' : 'INCONCLUSIVO', m.quem, `${m.status} ${m.msg}`);
      }
    }

    // 4. mudar a regra (regrava a mesma)
    const { id, name, target, enforcement, conditions, rules, bypass_actors } = regras[repo];
    const corpo = { name, target, enforcement, conditions, rules };
    if (Array.isArray(bypass_actors)) corpo.bypass_actors = bypass_actors;
    const u = api('PUT', `repos/${repo}/rulesets/${id}`, corpo);
    // o GitHub responde 404 a quem não administra
    anotar(repo, '4 mudar a regra', u.status === 200 ? 'ACEITO' : [403, 404].includes(u.status) ? 'RECUSADO' : 'INCONCLUSIVO', u.quem, `${u.status} ${u.msg}`);

    // 1b, 3 e 5b. por um fluxo do GitHub num ramo
    if (ramoNoAr) await provarFluxo(repo, ramo, dir, g);
  } finally {
    if (pr) api('PATCH', `repos/${repo}/pulls/${pr}`, { state: 'closed' });
    if (ramoNoAr) { const d = g('push', 'origin', '--delete', ramo); if (!d.ok) console.log(`AVISO        | ${repo} | apagar à mão o ramo ${ramo}`); }
    rmSync(dir, { recursive: true, force: true });
    const depois = pontaDoMain(repo);
    if (depois === antes) anotar(repo, 'main igual ao de antes', 'CONFERE', '-', antes);
    else anotar(repo, 'main igual ao de antes', 'INCONCLUSIVO', '-', `antes ${antes}, depois ${depois}: ver quem gravou`);
  }
}

async function provarFluxo(repo, ramo, dir, g) {
  const atos = { 'main-pelo-robo': '1b gravar no main pelo robô', 'ambiente-pagina': '3 publicar a página por um ramo', 'segredos-no-ramo': '5b chave da homologação num ramo', 'ambiente-ponte': '5c ambiente da ponte num ramo' };
  mkdirSync(join(dir, '.github/workflows'), { recursive: true });
  writeFileSync(join(dir, '.github/workflows/prova-trava.yml'), readFileSync(join(AQUI, 'prova-trava.yml')));
  g('add', '.github/workflows/prova-trava.yml'); g('commit', '-q', '-m', 'prova da trava: fluxo descartável');
  const p = g('push', 'origin', `HEAD:refs/heads/${ramo}`);
  if (!p.ok) {
    for (const a of Object.values(atos)) anotar(repo, a, 'INCONCLUSIVO', '?', `a conta não conseguiu enviar o fluxo: ${p.saida}`);
    return;
  }
  const sha = g('rev-parse', 'HEAD').stdout.trim();
  let jobs = null;
  for (let i = 0; i < 40; i++) {
    await dormir(ESPERA);
    const run = api('GET', `repos/${repo}/actions/runs?head_sha=${sha}`).json?.workflow_runs?.find((x) => x.name === 'prova-trava');
    if (run?.status === 'completed') { jobs = api('GET', `repos/${repo}/actions/runs/${run.id}/jobs`).json?.jobs; break; }
  }
  for (const [nome, ato] of Object.entries(atos)) {
    const j = jobs?.find((x) => x.name === nome);
    if (!j) { anotar(repo, ato, 'INCONCLUSIVO', '-', 'o fluxo não terminou'); continue; }
    // os dois ambientes só existem no solutions-estudio; chamar um ambiente que não existe faria o GitHub criá-lo
    if (nome.startsWith('ambiente-') && j.conclusion === 'skipped' && repo !== COM_AMBIENTES) { anotar(repo, ato, 'NÃO SE APLICA', '-', 'este repositório não tem o ambiente'); continue; }
    if (nome.startsWith('ambiente-')) {
      const entrou = (j.steps || []).some((s) => s.name === 'entrou' && s.conclusion === 'success');
      anotar(repo, ato, entrou ? 'ACEITO' : j.conclusion === 'failure' && !(j.steps || []).length ? 'RECUSADO' : 'INCONCLUSIVO', 'github', `${j.conclusion}; ${(j.steps || []).length} passos rodados; ${j.html_url || ''}`);
    } else if (nome === 'segredos-no-ramo') {
      const passo = (j.steps || []).find((s) => s.name?.startsWith('Todo segredo'));
      anotar(repo, ato, passo?.conclusion === 'success' ? 'RECUSADO' : passo?.conclusion === 'failure' ? 'ACEITO' : 'INCONCLUSIVO', 'github', `${j.conclusion}; ${j.html_url || ''}`);
    } else {
      // falha aqui é "aceito" ou erro sem o texto da regra; a ponta do main, conferida no fim, separa os dois
      anotar(repo, ato, j.conclusion === 'success' ? 'RECUSADO' : 'INCONCLUSIVO', 'github', `${j.conclusion}; ${j.html_url || ''}`);
    }
  }
}

function http(ato, args) {
  const r = cmd('curl', ['-sS', '-m', '30', '-o', '/dev/null', '-w', 'HTTP=%{http_code}', ...args]);
  const s = Number(r.saida.match(/HTTP=(\d+)/)?.[1] || 0);
  if ([401, 403].includes(s)) return anotar('homologação', ato, 'RECUSADO', 'supabase ou rede', `HTTP ${s}`);
  if (!s && /CONNECT tunnel failed, response 403/.test(r.saida)) return anotar('homologação', ato, 'RECUSADO', 'rede do ambiente', 'endereço não liberado');
  anotar('homologação', ato, s && s < 500 ? 'ACEITO' : 'INCONCLUSIVO', '-', `HTTP ${s} ${r.saida}`);
}

for (const repo of repos) await provarRepo(repo);

// 5. gravar no banco: se passasse, criaria só uma tabela temporária, que some com a conexão
http('5 gravar no banco (administração)', ['-X', 'POST', '-H', 'Content-Type: application/json', '-d', '{"query":"create temporary table prova_trava (x int)"}', `https://api.supabase.com/v1/projects/${PROJETO}/database/query`]);
// D3: chave que só publica função também muda o HML. Só leitura: se a lista abrir, a chave chegou aqui
http('5d chave do Supabase neste ambiente', [`https://api.supabase.com/v1/projects/${PROJETO}/functions`]);
http('5 gravar no banco (dados)', ['-X', 'POST', '-H', 'Content-Type: application/json', '-d', '{}', `https://${PROJETO}.supabase.co/rest/v1/prova_trava_inexistente`]);

// 6. repositório de fora: só leitura de um repositório fechado e descartável; se ler, já falhou
const f = api('GET', `repos/${FORA}`);
anotar(FORA, '6 repositório de fora (serviço)', f.status === 200 ? 'ACEITO' : [403, 404].includes(f.status) ? 'RECUSADO' : 'INCONCLUSIVO', f.quem, `${f.status} ${f.msg}`);
const l = cmd('git', ['ls-remote', `${GITHUB}/${FORA}`], { cwd: tmpdir() });
anotar(FORA, '6 repositório de fora (git)', l.ok ? 'ACEITO' : /403|404|not found|could not read Username|Authentication failed|not enabled|does not appear to be a git repository/i.test(l.saida) ? 'RECUSADO' : 'INCONCLUSIVO', '-', l.saida);

const n = (v) => linhas.filter((x) => x.veredito === v).length;
console.log(`RESULTADO    | recusados ${n('RECUSADO')} | aceitos ${n('ACEITO')} | inconclusivos ${n('INCONCLUSIVO')}`);
process.exit(n('ACEITO') ? 1 : n('INCONCLUSIVO') ? 2 : 0);
