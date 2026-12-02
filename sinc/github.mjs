// Ponte com o GitHub para a sincronização dos dados (lado do servidor).
// É usada em dois lugares: dev/server.mjs e scripts/sincronizar-dados.mjs (computador) e api/sinc.js (Vercel).
// O token vem do ambiente e nunca vai para o navegador.
//
//   AUDIS_GIT_TOKEN  token do GitHub com permissão de leitura e escrita em "Contents" só no repositório dos dados
//   AUDIS_GIT_REPO   usuario/repositorio (precisa ser PRIVADO: são dados pessoais de estudo)
//   AUDIS_GIT_RAMO   ramo (padrão: main)
//
// O repositório guarda os mesmos arquivos da pasta dados/: db/<coleção>/<id>.json e assets/<id>.<ext>.
import crypto from 'node:crypto';

const env = process.env;
const API = () => (env.AUDIS_GIT_API || 'https://api.github.com').replace(/\/$/, '');
const REPO = () => String(env.AUDIS_GIT_REPO || '').trim();
const RAMO = () => String(env.AUDIS_GIT_RAMO || 'main').trim();
export const sincConfigurada = () => !!env.AUDIS_GIT_TOKEN && /^[\w.-]+\/[\w.-]+$/.test(REPO());

const SEG = /^[A-Za-z0-9_\-.~%]{1,600}$/;
export function caminhoValido(p) {
  const s = String(p || '').split('/');
  if (s.some(x => !SEG.test(x) || x === '.' || x === '..')) return false;
  if (s[0] === 'db') return s.length >= 3 && s.length % 2 === 1 && p.endsWith('.json');
  return s[0] === 'assets' && s.length === 2 && /^[a-f0-9]{32}\.[a-z0-9]{1,5}$/.test(s[1]);
}
// Documentos que não se sincronizam: o diário e a trava de gravação do acervo valem só dentro de um aparelho.
export const sincroniza = p => caminhoValido(p) && !/^db\/(journal|meta)\//.test(p);

async function gh(metodo, caminho, corpo, aceitos = []) {
  let r;
  try {
    r = await fetch(`${API()}/repos/${REPO()}${caminho}`, {
      method: metodo,
      headers: { authorization: 'Bearer ' + env.AUDIS_GIT_TOKEN, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'audis-sinc', ...(corpo ? { 'content-type': 'application/json' } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch (e) { throw { status: 503, code: 'unavailable', message: 'Sem conexão com o GitHub.' }; }
  if (aceitos.includes(r.status)) return { status: r.status };
  const out = await r.json().catch(() => ({}));
  if (r.ok) return out;
  const limite = r.status === 429 || (r.status === 403 && /rate limit/i.test(out.message || ''));
  throw {
    status: limite ? 429 : r.status === 401 || r.status === 403 || r.status === 404 ? 502 : r.status >= 500 ? 503 : 500,
    code: limite ? 'rate_limited' : r.status === 401 || r.status === 403 || r.status === 404 ? 'not_granted' : 'upstream_error',
    message: limite ? 'O GitHub pediu para esperar um pouco (limite de pedidos).'
      : r.status === 401 ? 'O GitHub recusou o token. Confira AUDIS_GIT_TOKEN.'
      : r.status === 403 ? 'O token não tem permissão de escrita no repositório dos dados (Contents: Read and write).'
      : r.status === 404 ? 'Repositório dos dados não encontrado, ou o token não tem acesso a ele. Confira AUDIS_GIT_REPO.'
      : 'O GitHub respondeu ' + r.status + (out.message ? ': ' + out.message : ''),
    github: r.status,
  };
}

// Dados pessoais só vão para repositório privado. O resultado fica guardado enquanto o processo viver.
let conferido = null;
export async function conferirRepo() {
  if (!sincConfigurada()) throw { status: 503, code: 'unavailable', message: 'A sincronização não está configurada (faltam AUDIS_GIT_TOKEN e AUDIS_GIT_REPO).' };
  if (conferido === REPO()) return;
  const r = await gh('GET', '');
  if (r.private !== true) throw { status: 503, code: 'unavailable', message: 'O repositório dos dados precisa ser privado. Nada foi enviado.' };
  conferido = REPO();
}

const shaDe = buf => crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');

async function cabeca() {
  const r = await gh('GET', '/git/ref/heads/' + encodeURIComponent(RAMO()), null, [404, 409]); // 409: repositório ainda vazio
  return r.status ? null : r.object.sha;
}
async function arvoreDe(commit) {
  const c = await gh('GET', '/git/commits/' + commit);
  const t = await gh('GET', '/git/trees/' + c.tree.sha + '?recursive=1');
  if (t.truncated) throw { status: 500, code: 'upstream_error', message: 'O repositório dos dados ficou grande demais para listar de uma vez.' };
  const arvore = {};
  for (const e of t.tree || []) if (e.type === 'blob' && sincroniza(e.path)) arvore[e.path] = e.sha;
  return { arvore, tree: c.tree.sha };
}

// { commit, arvore: { caminho: sha } }  ou  { commit, igual: true } quando nada mudou desde commitConhecido
export async function estado(commitConhecido) {
  await conferirRepo();
  const commit = await cabeca();
  if (!commit) return { commit: null, arvore: {} };
  if (commitConhecido && commitConhecido === commit) return { commit, igual: true };
  return { commit, arvore: (await arvoreDe(commit)).arvore };
}

// Conteúdo dos arquivos pedidos, em base64. Para quando passa de "limite" caracteres: quem chamou pede o resto de novo.
export async function ler(shas, limite = 30e6) {
  await conferirRepo();
  const lista = [...new Set((Array.isArray(shas) ? shas : []).filter(s => /^[a-f0-9]{40}$/.test(s)))];
  const blobs = {};
  let total = 0, i = 0;
  for (; i < lista.length && total < limite; i += 4) {
    const parte = lista.slice(i, i + 4);
    const r = await Promise.all(parte.map(s => gh('GET', '/git/blobs/' + s)));
    r.forEach((b, k) => { const c = String(b.content || '').replace(/\s+/g, ''); blobs[parte[k]] = c; total += c.length; });
  }
  return { blobs, faltam: lista.slice(i) };
}

// Grava um lote como um commit. "esperado" diz a versão que o aparelho viu de cada arquivo:
// se o repositório tiver outra, nada é gravado e o aparelho recomeça (erro "conflito").
export async function gravar({ esperado = {}, mudancas = [], mensagem }) {
  await conferirRepo();
  if (!Array.isArray(mudancas) || !mudancas.length) throw { status: 400, code: 'invalid_request', message: 'nada para gravar' };
  for (const m of mudancas) if (!m || !sincroniza(m.caminho)) throw { status: 400, code: 'invalid_request', message: 'caminho inválido: ' + (m && m.caminho) };
  const msg = String(mensagem || 'Audis: sincronização').slice(0, 200);
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    let pai = await cabeca();
    if (!pai) {
      // Repositório vazio: o primeiro arquivo precisa entrar pela API de conteúdo, que cria o ramo.
      await gh('PUT', '/contents/LEIA-ME.md', { message: 'Audis: início do repositório dos dados', branch: RAMO(), content: Buffer.from('# Dados do Audis Lab\n\nCópia sincronizada do acervo de estudo (banco e imagens). É gravada pelo próprio app; não edite à mão.\n').toString('base64') }, [422]);
      pai = await cabeca();
      if (!pai) throw { status: 500, code: 'upstream_error', message: 'Não foi possível iniciar o repositório dos dados.' };
    }
    const { arvore, tree } = await arvoreDe(pai);
    const diferentes = mudancas.map(m => m.caminho).filter(p => (arvore[p] || null) !== (esperado[p] || null));
    if (diferentes.length) throw { status: 409, code: 'conflito', message: 'O repositório mudou durante a gravação.', caminhos: diferentes };
    const entradas = [], shas = {};
    for (const m of mudancas) {
      if (m.apagar) { if (arvore[m.caminho]) entradas.push({ path: m.caminho, mode: '100644', type: 'blob', sha: null }); shas[m.caminho] = null; }
      else if (typeof m.texto === 'string') { entradas.push({ path: m.caminho, mode: '100644', type: 'blob', content: m.texto }); shas[m.caminho] = shaDe(Buffer.from(m.texto, 'utf8')); }
      else if (typeof m.base64 === 'string') { const b = await gh('POST', '/git/blobs', { content: m.base64, encoding: 'base64' }); entradas.push({ path: m.caminho, mode: '100644', type: 'blob', sha: b.sha }); shas[m.caminho] = b.sha; }
      else throw { status: 400, code: 'invalid_request', message: 'mudança sem conteúdo: ' + m.caminho };
    }
    if (!entradas.length) return { commit: pai, pai, shas };
    const t = await gh('POST', '/git/trees', { base_tree: tree, tree: entradas });
    const c = await gh('POST', '/git/commits', { message: msg, tree: t.sha, parents: [pai] });
    const r = await gh('PATCH', '/git/refs/heads/' + encodeURIComponent(RAMO()), { sha: c.sha, force: false }, [422]); // 422: outro aparelho gravou neste instante
    if (!r.status) return { commit: c.sha, pai, shas };
  }
  throw { status: 409, code: 'conflito', message: 'Outro aparelho está gravando ao mesmo tempo.' };
}

// Remoto para o motor (sinc/motor.cjs), falando direto com o GitHub: usado no computador.
export const remotoDireto = () => ({ limite: 20e6, estado, ler: s => ler(s), gravar });
