// GitHub de mentira para os testes da sincronização: guarda blobs, árvores e commits na memória
// e responde às mesmas rotas que sinc/github.mjs usa. Não é enviado a lugar nenhum.
import http from 'node:http';
import crypto from 'node:crypto';

export function githubSimulado({ privado = true } = {}) {
  const blobs = new Map(), arvores = new Map(), commits = new Map();
  let cabeca = null, pedidos = 0;
  const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
  const guardarBlob = buf => { const s = crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex'); blobs.set(s, buf); return s; };
  const guardarArvore = mapa => { const s = sha1(JSON.stringify(Object.entries(mapa).sort())); arvores.set(s, mapa); return s; };
  const novoCommit = (tree, pais, message) => { const s = sha1(JSON.stringify({ tree, pais, message, n: commits.size })); commits.set(s, { tree, pais, message }); return s; };

  const servidor = http.createServer(async (req, res) => {
    pedidos++;
    const ch = []; for await (const c of req) ch.push(c);
    const corpo = ch.length ? JSON.parse(Buffer.concat(ch).toString('utf8')) : null;
    const url = new URL(req.url, 'http://x');
    const p = url.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '');
    const ok = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.headers.authorization !== 'Bearer token-de-teste') return ok(401, { message: 'Bad credentials' });
    let m;
    if (req.method === 'GET' && p === '') return ok(200, { private: privado });
    if (req.method === 'GET' && p === '/git/ref/heads/main') return cabeca ? ok(200, { object: { sha: cabeca } }) : ok(409, { message: 'Git Repository is empty.' });
    if (req.method === 'GET' && (m = /^\/git\/commits\/(\w+)$/.exec(p))) { const c = commits.get(m[1]); return c ? ok(200, { sha: m[1], tree: { sha: c.tree } }) : ok(404, {}); }
    if (req.method === 'GET' && (m = /^\/git\/trees\/(\w+)$/.exec(p))) { const t = arvores.get(m[1]); return t ? ok(200, { truncated: false, tree: Object.entries(t).map(([path, sha]) => ({ path, sha, type: 'blob', mode: '100644' })) }) : ok(404, {}); }
    if (req.method === 'GET' && (m = /^\/git\/blobs\/(\w+)$/.exec(p))) { const b = blobs.get(m[1]); return b ? ok(200, { encoding: 'base64', content: b.toString('base64').replace(/(.{60})/g, '$1\n') }) : ok(404, {}); }
    if (req.method === 'POST' && p === '/git/blobs') return ok(201, { sha: guardarBlob(Buffer.from(corpo.content, corpo.encoding === 'base64' ? 'base64' : 'utf8')) });
    if (req.method === 'POST' && p === '/git/trees') {
      const mapa = { ...(arvores.get(corpo.base_tree) || {}) };
      for (const e of corpo.tree) { if (e.sha === null) { if (!(e.path in mapa)) return ok(422, { message: 'caminho inexistente' }); delete mapa[e.path]; } else mapa[e.path] = e.sha || guardarBlob(Buffer.from(e.content, 'utf8')); }
      return ok(201, { sha: guardarArvore(mapa) });
    }
    if (req.method === 'POST' && p === '/git/commits') return ok(201, { sha: novoCommit(corpo.tree, corpo.parents, corpo.message) });
    if (req.method === 'PATCH' && p === '/git/refs/heads/main') { if (commits.get(corpo.sha).pais[0] !== cabeca) return ok(422, { message: 'Update is not a fast forward' }); cabeca = corpo.sha; return ok(200, { object: { sha: cabeca } }); }
    if (req.method === 'PUT' && p === '/contents/LEIA-ME.md') { if (cabeca) return ok(422, {}); cabeca = novoCommit(guardarArvore({ 'LEIA-ME.md': guardarBlob(Buffer.from(corpo.content, 'base64')) }), [], corpo.message); return ok(201, {}); }
    return ok(404, { message: 'rota não simulada: ' + req.method + ' ' + p });
  });
  return {
    iniciar: () => new Promise(ok => servidor.listen(0, '127.0.0.1', () => ok('http://127.0.0.1:' + servidor.address().port))),
    parar: () => new Promise(ok => servidor.close(ok)),
    arquivos: () => (cabeca ? Object.fromEntries(Object.entries(arvores.get(commits.get(cabeca).tree)).map(([p, s]) => [p, blobs.get(s).toString('utf8')])) : {}),
    commits: () => { const out = []; for (let c = cabeca; c; c = commits.get(c).pais[0]) out.push(commits.get(c).message); return out; },
    pedidos: () => pedidos,
  };
}
