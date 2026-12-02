// Nuvem de mentira para os testes da sincronização. Não fala com a internet.
//   redisSimulado()   um Redis na memória que responde como a API REST da Upstash (só os comandos que sinc/redis.mjs usa)
//   vercelSimulado()  faz o papel do Vercel: chama as funções de api/ e, se pedido, serve a pasta site/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const corpoDe = async req => { const ch = []; for await (const c of req) ch.push(c); return Buffer.concat(ch).toString('utf8'); };
const ouvir = srv => new Promise(ok => srv.listen(0, '127.0.0.1', () => ok('http://127.0.0.1:' + srv.address().port)));

export function redisSimulado() {
  const dados = new Map(), vence = new Map();
  let pedidos = 0;
  const vivo = k => { if (vence.has(k) && vence.get(k) <= Date.now()) { dados.delete(k); vence.delete(k); } return dados.has(k); };
  function rodar([nome, ...a]) {
    const k = a[0];
    switch (String(nome).toUpperCase()) {
      case 'PING': return 'PONG';
      case 'GET': return vivo(k) ? dados.get(k) : null;
      case 'MGET': return a.map(x => (vivo(x) ? dados.get(x) : null));
      case 'SET': {
        const nx = a.includes('NX'), px = a.indexOf('PX');
        if (nx && vivo(k)) return null;
        dados.set(k, a[1]); vence.delete(k);
        if (px > 0) vence.set(k, Date.now() + Number(a[px + 1]));
        return 'OK';
      }
      case 'DEL': { const tinha = vivo(k); dados.delete(k); vence.delete(k); return tinha ? 1 : 0; }
      case 'INCR': { const n = (vivo(k) ? Number(dados.get(k)) : 0) + 1; dados.set(k, String(n)); return n; }
      case 'EXPIRE': if (!vivo(k)) return 0; vence.set(k, Date.now() + Number(a[1]) * 1000); return 1;
      case 'HGETALL': return vivo(k) ? Object.entries(dados.get(k)).flat() : [];
      case 'HSET': { const h = vivo(k) ? dados.get(k) : {}; for (let i = 1; i + 1 < a.length; i += 2) h[a[i]] = a[i + 1]; dados.set(k, h); return (a.length - 1) / 2; }
      case 'HDEL': { const h = vivo(k) ? dados.get(k) : {}; let n = 0; for (const f of a.slice(1)) if (f in h) { delete h[f]; n++; } return n; }
      default: throw new Error('ERR comando não simulado: ' + nome);
    }
  }
  const servidor = http.createServer(async (req, res) => {
    pedidos++;
    const ok = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.headers.authorization !== 'Bearer chave-de-teste') return ok(401, { error: 'WRONGPASS' });
    const corpo = JSON.parse(await corpoDe(req));
    const um = c => { try { return { result: rodar(c) }; } catch (e) { return { error: e.message }; } };
    if (req.url === '/pipeline' || req.url === '/multi-exec') return ok(200, corpo.map(um));
    const r = um(corpo);
    return ok(r.error ? 400 : 200, r);
  });
  return {
    iniciar: () => ouvir(servidor),
    parar: () => new Promise(ok => servidor.close(ok)),
    pedidos: () => pedidos,
    // { nome do arquivo: conteúdo } do que está valendo
    arquivos: () => Object.fromEntries(Object.entries(dados.get('audis:arv') || {}).map(([p, s]) => { const v = dados.get('audis:b:' + s); return [p, v.startsWith('t:') ? v.slice(2) : Buffer.from(v.slice(2), 'base64')]; })),
    gravacoes: () => Number(dados.get('audis:c') || 0),
    comPrazo: () => [...vence.keys()].filter(k => k.startsWith('audis:b:')).length,
    travado: () => vivo('audis:trava'),
  };
}

export async function vercelSimulado({ site = false } = {}) {
  const funcoes = { config: (await import('../api/config.js')).default, sinc: (await import('../api/sinc.js')).default };
  const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', webmanifest: 'application/manifest+json' };
  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const m = /^\/api\/(\w+)$/.exec(url.pathname);
    if (m && funcoes[m[1]]) {
      try { req.body = JSON.parse((await corpoDe(req)) || '{}'); } catch { req.body = {}; }
      res.status = s => { res.statusCode = s; return res; };
      res.json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
      return funcoes[m[1]](req, res);
    }
    const f = path.join(raiz, 'site', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    if (!site || !f.startsWith(path.join(raiz, 'site')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<h1>404</h1>'); }
    res.writeHead(200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  });
  return { url: await ouvir(servidor), parar: () => new Promise(ok => { servidor.closeAllConnections(); servidor.close(ok); }) };
}
