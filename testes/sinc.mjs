// Teste da sincronização: dois "aparelhos" (duas pastas no formato de dados/) trocando dados
// por uma nuvem simulada na memória (o banco e a função api/sinc). Não toca na pasta dados/ nem na internet.
//   npm run test:sinc
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { redisSimulado, vercelSimulado } from './nuvem-simulada.mjs';

const gh = redisSimulado(); // o banco onde a nuvem guarda os dados
Object.assign(process.env, { KV_REST_API_URL: await gh.iniciar(), KV_REST_API_TOKEN: 'chave-de-teste', AUDIS_SENHA: 'senha-de-teste', UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '' });
const vercel = await vercelSimulado();
process.env.AUDIS_SINC_URL = vercel.url;
const { sincronizarPasta } = await import('../sinc/pasta.mjs');
const { remotoHttp } = await import('../sinc/remoto-http.mjs');
const banco = await import('../sinc/redis.mjs');
const motor = (await import('../sinc/motor.cjs')).default;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audis-sinc-'));
const A = path.join(tmp, 'a', 'dados'), B = path.join(tmp, 'b', 'dados');
const arq = (d, p) => path.join(d, ...p.split('/'));
const por = (d, p, v) => { fs.mkdirSync(path.dirname(arq(d, p)), { recursive: true }); fs.writeFileSync(arq(d, p), typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v, null, 2)); };
const ler = (d, p) => JSON.parse(fs.readFileSync(arq(d, p), 'utf8'));
const tem = (d, p) => fs.existsSync(arq(d, p));
const pagina = registros => ({ collection: 'errors', records: registros, updatedAt: 'x', writeId: 'w' + Math.random() });
const reg = (rev, value) => ({ position: 0, rev, value });
let n = 0;
const passo = async (nome, fn) => { await fn(); n++; console.log('ok   ' + nome); };

try {
  await passo('primeira vez: o aparelho com dados envia tudo', async () => {
    por(A, 'db/pages/errors.p1.json', pagina({ e1: reg(1, { id: 'e1', t: 'um' }), e2: reg(1, { id: 'e2', t: 'dois' }) }));
    por(A, 'db/mapas/m1.json', { nome: 'Mapa', pags: [{ id: 'p1', titulo: 'A', ramos: [{ id: 'r1', itens: [{ id: 'i1', x: 'um' }] }] }], srs: { s: 1 } });
    por(A, 'db/quadro/com%3Adois.json', { title: 'acento é ç' });
    por(A, 'db/meta/journal.json', { id: 'não vai' });
    por(A, 'db/journal/j-0.json', { jid: 'não vai' });
    por(A, 'assets/' + 'ab'.repeat(16) + '.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 255, 1, 2]));
    const r = await sincronizarPasta(A);
    assert.equal(r.enviados, 4);
    const f = gh.arquivos();
    assert.deepEqual(Object.keys(f).sort(), ['assets/' + 'ab'.repeat(16) + '.png', 'db/mapas/m1.json', 'db/pages/errors.p1.json', 'db/quadro/com%3Adois.json']);
    assert.equal(JSON.parse(f['db/quadro/com%3Adois.json']).title, 'acento é ç');
    assert.ok(f['assets/' + 'ab'.repeat(16) + '.png'].equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 255, 1, 2])));
  });

  await passo('aparelho vazio recebe tudo, igual byte a byte', async () => {
    const r = await sincronizarPasta(B);
    assert.equal(r.recebidos.length, 4); assert.equal(r.enviados, 0);
    for (const p of ['db/pages/errors.p1.json', 'db/mapas/m1.json', 'assets/' + 'ab'.repeat(16) + '.png']) assert.ok(fs.readFileSync(arq(A, p)).equals(fs.readFileSync(arq(B, p))), p);
    assert.ok(!tem(B, 'db/meta/journal.json'));
  });

  await passo('sem mudança: uma consulta só e nada trafega', async () => {
    const antes = gh.pedidos();
    const r = await sincronizarPasta(A);
    assert.deepEqual([r.enviados, r.recebidos.length], [0, 0]);
    assert.equal(gh.pedidos() - antes, 1, 'pedidos: ' + (gh.pedidos() - antes));
  });

  await passo('mudança, criação e exclusão passam de um aparelho ao outro', async () => {
    por(B, 'db/fcards/srs.json', { c1: { d: '2026-12-02' } });
    por(B, 'db/mapas/m1.json', { ...ler(B, 'db/mapas/m1.json'), nome: 'Mapa novo' });
    fs.unlinkSync(arq(B, 'db/quadro/com%3Adois.json'));
    assert.equal((await sincronizarPasta(B)).enviados, 3);
    const r = await sincronizarPasta(A);
    assert.equal(r.recebidos.length, 3);
    assert.equal(ler(A, 'db/mapas/m1.json').nome, 'Mapa novo');
    assert.ok(tem(A, 'db/fcards/srs.json') && !tem(A, 'db/quadro/com%3Adois.json'));
  });

  await passo('acervo: os dois mudam registros diferentes da mesma página e nada se perde', async () => {
    const pa = ler(A, 'db/pages/errors.p1.json'), pb = ler(B, 'db/pages/errors.p1.json');
    pa.records.e1 = reg(5, { id: 'e1', t: 'um (A)' }); pa.records.e3 = reg(5, { id: 'e3', t: 'novo de A' });
    pb.records.e2 = reg(6, { id: 'e2', t: 'dois (B)' });
    por(A, 'db/pages/errors.p1.json', pa); por(B, 'db/pages/errors.p1.json', pb);
    await sincronizarPasta(A);
    const r = await sincronizarPasta(B);
    assert.equal(r.juntados, 1);
    await sincronizarPasta(A);
    for (const d of [A, B]) {
      const x = ler(d, 'db/pages/errors.p1.json').records;
      assert.deepEqual([x.e1.value.t, x.e2.value.t, x.e3.value.t], ['um (A)', 'dois (B)', 'novo de A']);
    }
    assert.equal(ler(A, 'db/pages/errors.p1.json').writeId, ler(B, 'db/pages/errors.p1.json').writeId);
  });

  await passo('acervo: mesmo registro mudado nos dois vale o mais recente; registro apagado some', async () => {
    const pa = ler(A, 'db/pages/errors.p1.json'), pb = ler(B, 'db/pages/errors.p1.json');
    pa.records.e1 = reg(10, { id: 'e1', t: 'antigo' }); delete pa.records.e3;
    pb.records.e1 = reg(11, { id: 'e1', t: 'recente' });
    por(A, 'db/pages/errors.p1.json', pa); por(B, 'db/pages/errors.p1.json', pb);
    await sincronizarPasta(B); await sincronizarPasta(A); await sincronizarPasta(B);
    for (const d of [A, B]) { const x = ler(d, 'db/pages/errors.p1.json').records; assert.equal(x.e1.value.t, 'recente'); assert.ok(!x.e3 && x.e2); }
  });

  await passo('mapa: os dois mudam partes diferentes do mesmo documento', async () => {
    const ma = ler(A, 'db/mapas/m1.json'), mb = ler(B, 'db/mapas/m1.json');
    ma.srs = { s: 2, d: '2026-12-05' };
    ma.pags[0].ramos[0].itens.push({ id: 'i2', x: 'dois, de A' });
    mb.pags[0].ramos[0].itens[0].x = 'um, corrigido em B';
    mb.pags.push({ id: 'p2', titulo: 'B', ramos: [] });
    por(A, 'db/mapas/m1.json', ma); por(B, 'db/mapas/m1.json', mb);
    await sincronizarPasta(A); await sincronizarPasta(B); await sincronizarPasta(A);
    for (const d of [A, B]) {
      const m = ler(d, 'db/mapas/m1.json');
      assert.deepEqual(m.srs, { s: 2, d: '2026-12-05' });
      assert.deepEqual(m.pags.map(p => p.id), ['p1', 'p2']);
      assert.deepEqual(m.pags[0].ramos[0].itens.map(i => i.x), ['um, corrigido em B', 'dois, de A']);
    }
  });

  await passo('tempo ouvido: ao juntar, vale o maior valor', async () => {
    por(A, 'db/ouvir/tempo.json', { dias: { '2026-12-01': { dir: 100 } } });
    await sincronizarPasta(A); await sincronizarPasta(B);
    por(A, 'db/ouvir/tempo.json', { dias: { '2026-12-01': { dir: 400 } } });
    por(B, 'db/ouvir/tempo.json', { dias: { '2026-12-01': { dir: 250, port: 60 } } });
    await sincronizarPasta(A); await sincronizarPasta(B); await sincronizarPasta(A);
    for (const d of [A, B]) assert.deepEqual(ler(d, 'db/ouvir/tempo.json').dias['2026-12-01'], { dir: 400, port: 60 });
  });

  await passo('outro aparelho grava entre a leitura e o envio: recomeça e junta', async () => {
    por(A, 'db/fcards/srs.json', { ...ler(A, 'db/fcards/srs.json'), c2: { d: 'A' } });
    por(B, 'db/fcards/srs.json', { ...ler(B, 'db/fcards/srs.json'), c3: { d: 'B' } });
    const direto = remotoHttp();
    let furou = false;
    const remoto = { ...direto, async gravar(g) { if (!furou) { furou = true; await sincronizarPasta(A); } return direto.gravar(g); } };
    const { pastaLocal } = await import('../sinc/pasta.mjs');
    const r = await motor.sincronizar({ local: pastaLocal(B), remoto, quem: 'teste' });
    assert.equal(r.juntados, 1);
    await sincronizarPasta(A);
    for (const d of [A, B]) assert.deepEqual(Object.keys(ler(d, 'db/fcards/srs.json')).sort(), ['c1', 'c2', 'c3']);
  });

  await passo('primeira vez com dados diferentes dos dois lados: pede para escolher', async () => {
    const C = path.join(tmp, 'c', 'dados');
    por(C, 'db/pages/errors.p9.json', pagina({ z: reg(1, { id: 'z' }) }));
    await assert.rejects(sincronizarPasta(C), e => e.code === 'escolher');
    assert.ok(tem(C, 'db/pages/errors.p9.json') && !tem(C, 'db/mapas/m1.json'), 'nada muda antes da escolha');
    const r = await sincronizarPasta(C, { modo: 'receber' });
    assert.ok(r.copia && fs.existsSync(path.join(r.copia, 'db', 'pages', 'errors.p9.json')), 'cópia feita antes de receber');
    assert.ok(!tem(C, 'db/pages/errors.p9.json') && tem(C, 'db/mapas/m1.json'));
    assert.ok(!gh.arquivos()['db/pages/errors.p9.json']);
  });

  await passo('primeira sincronização interrompida no meio continua sem pedir escolha', async () => {
    const D = path.join(tmp, 'd', 'dados');
    const { pastaLocal } = await import('../sinc/pasta.mjs');
    const direto = remotoHttp();
    const cai = { ...direto, ler: async () => { throw { code: 'offline', message: 'caiu' }; } };
    await assert.rejects(motor.sincronizar({ local: pastaLocal(D), remoto: cai }), e => e.code === 'offline');
    por(D, 'db/pages/errors.demo.json', pagina({ d: reg(1, {}) })); // o app criou algo enquanto isso
    const r = await sincronizarPasta(D);
    assert.ok(r.recebidos.length >= 4 && tem(D, 'db/mapas/m1.json') && !tem(D, 'db/pages/errors.demo.json'));
  });

  await passo('senha errada é recusada e nada é gravado', async () => {
    const antes = gh.gravacoes();
    const r = await fetch(vercel.url + '/api/sinc', { method: 'POST', headers: { 'content-type': 'application/json', 'x-audis-senha': 'errada' }, body: JSON.stringify({ acao: 'gravar', esperado: {}, mudancas: [{ caminho: 'db/mapas/x.json', texto: '{}' }] }) });
    assert.equal(r.status, 401);
    assert.equal((await fetch(vercel.url + '/api/sinc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"acao":"estado"}' })).status, 401);
    assert.equal(gh.gravacoes(), antes);
  });

  await passo('versões antigas ficam com prazo, as atuais não; a trava é solta', async () => {
    assert.ok(gh.comPrazo() > 0);
    const atual = await banco.estado();
    const r = await banco.ler(Object.values(atual.arvore));
    assert.equal(Object.keys(r.blobs).length + r.faltam.length, new Set(Object.values(atual.arvore)).size);
    assert.ok(!gh.travado());
  });

  await passo('caminhos fora de db/ e assets/ são recusados', async () => {
    for (const p of ['../x.json', 'db/../../x.json', 'README.md', 'db/meta/lock.json', 'assets/x.png', '.github/workflows/a.yml'])
      await assert.rejects(banco.gravar({ esperado: {}, mudancas: [{ caminho: p, texto: '{}' }] }), e => e.code === 'invalid_request', p);
  });

  console.log(`\n${n} verificações passaram. Gravações na nuvem simulada: ${gh.gravacoes()}`);
} finally {
  await vercel.parar(); await gh.parar();
  fs.rmSync(tmp, { recursive: true, force: true });
}
