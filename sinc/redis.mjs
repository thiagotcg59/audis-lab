// Onde a sincronização guarda os dados: um banco Redis da Upstash, criado pelo painel do Vercel
// (Storage › Upstash › Redis). É usado só por api/sinc.js, dentro do Vercel; a chave nunca vai para o navegador.
// O Vercel cria as variáveis sozinho ao ligar o banco ao projeto:
//   KV_REST_API_URL e KV_REST_API_TOKEN   (ou UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN)
//
// O que fica no banco:
//   audis:c          número da última gravação (o "commit" que os aparelhos comparam)
//   audis:arv        hash: caminho do arquivo -> sha do conteúdo atual
//   audis:b:<sha>    o conteúdo ("t:" + texto JSON, ou "b:" + base64 de uma imagem)
//   audis:trava      trava curta, para dois aparelhos não gravarem no mesmo instante
// A versão anterior de cada arquivo fica guardada por 30 dias: é ela que permite juntar
// direito quando dois aparelhos mudam o mesmo documento.
import crypto from 'node:crypto';
import { sincroniza } from './caminhos.mjs';

const env = process.env;
const URL_ = () => String(env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '').replace(/\/$/, '');
const TOKEN = () => env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '';
export const sincConfigurada = () => /^https?:\/\//.test(URL_()) && !!TOKEN();

const K = { c: 'audis:c', arv: 'audis:arv', trava: 'audis:trava', b: s => 'audis:b:' + s };
const GUARDA = 30 * 24 * 3600; // segundos que uma versão antiga fica guardada
const PEDACO = 800000;         // tamanho de cada pedido ao banco

async function pedir(caminho, corpo) {
  if (!sincConfigurada()) throw { status: 503, code: 'unavailable', message: 'A sincronização não está configurada (falta ligar um banco Redis ao projeto no Vercel).' };
  let r;
  try { r = await fetch(URL_() + caminho, { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN(), 'content-type': 'application/json' }, body: JSON.stringify(corpo) }); }
  catch { throw { status: 503, code: 'unavailable', message: 'Sem conexão com o banco da sincronização.' }; }
  const out = await r.json().catch(() => null);
  const erro = !r.ok || !out ? (out && out.error) || 'resposta ' + r.status : Array.isArray(out) ? (out.find(x => x && x.error) || {}).error : out.error;
  if (erro) {
    const cheio = /max.*(size|limit)|quota|exceeded|OOM/i.test(erro);
    throw { status: r.status === 401 || r.status === 403 ? 502 : cheio ? 507 : 503, code: r.status === 401 || r.status === 403 ? 'not_granted' : 'upstream_error',
      message: r.status === 401 || r.status === 403 ? 'O banco da sincronização recusou a chave. Confira as variáveis do Redis no Vercel.' : cheio ? 'O banco da sincronização atingiu um limite do plano: ' + erro : 'O banco da sincronização respondeu com erro: ' + erro };
  }
  return Array.isArray(out) ? out.map(x => x.result) : out.result;
}
const cmd = c => pedir('', c);
const varios = cs => (cs.length ? pedir('/pipeline', cs) : Promise.resolve([]));
const juntos = cs => pedir('/multi-exec', cs); // tudo ou nada

const shaDe = buf => crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
const emObjeto = lista => { const o = {}; for (let i = 0; i + 1 < (lista || []).length; i += 2) o[lista[i]] = lista[i + 1]; return o; };

export async function testar() { await cmd(['PING']); return { ok: true }; }

// { commit, arvore: { caminho: sha } }  ou  { commit, igual: true } quando nada mudou desde commitConhecido
export async function estado(commitConhecido) {
  const c = await cmd(['GET', K.c]);
  if (c === null || c === undefined) return { commit: null, arvore: {} };
  if (commitConhecido && String(commitConhecido) === String(c)) return { commit: String(c), igual: true };
  return { commit: String(c), arvore: emObjeto(await cmd(['HGETALL', K.arv])) };
}

// Conteúdo das versões pedidas, em base64. Para quando passa de "limite" caracteres: quem chamou pede o resto de novo.
export async function ler(shas, limite = 2e6) {
  const lista = [...new Set((Array.isArray(shas) ? shas : []).filter(s => /^[a-f0-9]{40}$/.test(s)))];
  const blobs = {};
  let total = 0, i = 0;
  for (; i < lista.length && total < limite; i += 8) {
    const parte = lista.slice(i, i + 8);
    const r = await cmd(['MGET', ...parte.map(K.b)]);
    r.forEach((v, k) => {
      if (typeof v !== 'string') return; // versão antiga que já saiu do banco
      const b64 = v.startsWith('t:') ? Buffer.from(v.slice(2), 'utf8').toString('base64') : v.slice(2);
      blobs[parte[k]] = b64; total += b64.length;
    });
  }
  return { blobs, faltam: lista.slice(i) };
}

// Grava um lote. "esperado" diz a versão que o aparelho viu de cada arquivo:
// se o banco tiver outra, nada é gravado e o aparelho recomeça (erro "conflito").
export async function gravar({ esperado = {}, mudancas = [] }) {
  if (!Array.isArray(mudancas) || !mudancas.length) throw { status: 400, code: 'invalid_request', message: 'nada para gravar' };
  for (const m of mudancas) if (!m || !sincroniza(m.caminho)) throw { status: 400, code: 'invalid_request', message: 'caminho inválido: ' + (m && m.caminho) };
  const dono = crypto.randomUUID();
  let peguei = false;
  for (let i = 0; i < 24 && !peguei; i++) {
    peguei = (await cmd(['SET', K.trava, dono, 'NX', 'PX', '20000'])) === 'OK';
    if (!peguei) await new Promise(ok => setTimeout(ok, 250));
  }
  if (!peguei) throw { status: 409, code: 'conflito', message: 'Outro aparelho está gravando ao mesmo tempo.' };
  try {
    const [c, lista] = await varios([['GET', K.c], ['HGETALL', K.arv]]);
    const arvore = emObjeto(lista);
    const diferentes = mudancas.map(m => m.caminho).filter(p => (arvore[p] || null) !== (esperado[p] || null));
    if (diferentes.length) throw { status: 409, code: 'conflito', message: 'Os dados mudaram durante a gravação.', caminhos: diferentes };

    const shas = {}, conteudos = [], por = [], tirar = [], antigos = new Set();
    for (const m of mudancas) {
      if (arvore[m.caminho]) antigos.add(arvore[m.caminho]);
      if (m.apagar) { shas[m.caminho] = null; if (arvore[m.caminho]) tirar.push(m.caminho); delete arvore[m.caminho]; continue; }
      let s, valor;
      if (typeof m.texto === 'string') { s = shaDe(Buffer.from(m.texto, 'utf8')); valor = 't:' + m.texto; }
      else if (typeof m.base64 === 'string') { s = shaDe(Buffer.from(m.base64, 'base64')); valor = 'b:' + m.base64; }
      else throw { status: 400, code: 'invalid_request', message: 'mudança sem conteúdo: ' + m.caminho };
      shas[m.caminho] = s; arvore[m.caminho] = s;
      conteudos.push(['SET', K.b(s), valor]); por.push(m.caminho, s);
    }
    // 1. Os conteúdos, em pedidos pequenos. O nome é o sha, então repetir não estraga nada.
    let lote = [], tam = 0;
    for (const x of conteudos) {
      if (lote.length && tam + x[2].length > PEDACO) { await varios(lote); lote = []; tam = 0; }
      lote.push(x); tam += x[2].length;
    }
    await varios(lote);
    // 2. A lista de arquivos e o número da gravação, de uma vez só.
    const emUso = new Set(Object.values(arvore));
    const fim = [];
    if (por.length) fim.push(['HSET', K.arv, ...por]);
    if (tirar.length) fim.push(['HDEL', K.arv, ...tirar]);
    for (const s of antigos) if (!emUso.has(s)) fim.push(['EXPIRE', K.b(s), String(GUARDA)]);
    fim.push(['INCR', K.c]);
    const r = await juntos(fim);
    return { commit: String(r.at(-1)), pai: c === null || c === undefined ? null : String(c), shas };
  } finally {
    try { if ((await cmd(['GET', K.trava])) === dono) await cmd(['DEL', K.trava]); } catch {}
  }
}
