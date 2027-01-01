// Teste do lembrete de estudo (módulo 51, lembrete/servidor.mjs, api/lembrete.js e o aviso em pages/sw.js):
// um "celular" com o site de site/, GitHub simulado e relógio do servidor simulado. Nenhum aviso sai para a internet.
//   npm run test:lembrete     (precisa de npm install e do Chromium do Playwright)
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { githubSimulado } from './github-simulado.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const FOTOS = process.env.AUDIS_FOTOS || null; // pasta para guardar imagens das telas (opcional)
const gh = githubSimulado();
Object.assign(process.env, { AUDIS_GIT_API: await gh.iniciar(), AUDIS_GIT_TOKEN: 'token-de-teste', AUDIS_GIT_REPO: 'aluno/audis-dados', AUDIS_SENHA: 'senha-de-teste', CRON_SECRET: '', ANTHROPIC_API_KEY: '', ELEVENLABS_API_KEY: '', GOOGLE_TTS_API_KEY: '' });
await new Promise((ok, no) => spawn(process.execPath, [path.join(raiz, 'scripts/build-pages.mjs')], { stdio: 'ignore' }).on('exit', c => (c ? no(new Error('build-pages falhou')) : ok())));
const S = await import('../lembrete/servidor.mjs');
const { gravar } = await import('../sinc/github.mjs');
const api = { config: (await import('../api/config.js')).default, sinc: (await import('../api/sinc.js')).default, lembrete: (await import('../api/lembrete.js')).default };
const testes = [];
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', webmanifest: 'application/manifest+json' };
const vercel = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), m = /^\/api\/(\w+)$/.exec(url.pathname);
  if (m && api[m[1]]) {
    const ch = []; for await (const c of req) ch.push(c);
    try { req.body = JSON.parse(Buffer.concat(ch).toString('utf8') || '{}'); } catch { req.body = {}; }
    res.status = s => { res.statusCode = s; return res; };
    res.json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    // o aviso de teste não sai daqui: só se anota que foi pedido, com a senha
    if (m[1] === 'lembrete' && req.method === 'POST') { testes.push({ senha: req.headers['x-audis-senha'], ok: S.inscricaoOk(req.body.sub) }); return res.status(200).json({ ok: true }); }
    return api[m[1]](req, res);
  }
  const f = path.join(raiz, 'site', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
  if (!f.startsWith(path.join(raiz, 'site')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(ok => vercel.listen(0, '127.0.0.1', ok));
const SITE = 'http://127.0.0.1:' + vercel.address().port;
const pausa = ms => new Promise(r => setTimeout(r, ms));
const espera = async (fn, oque, ms = 20000) => { const fim = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > fim) assert.fail('não aconteceu: ' + oque); await pausa(200); } };
const noRepo = p => { const t = gh.arquivos()[`db/${p}.json`]; return t ? JSON.parse(t) : null; };
const poe = async (p, dados) => { const caminho = `db/${p}.json`, t = gh.arquivos()[caminho], sha = t === undefined ? null : crypto.createHash('sha1').update(`blob ${Buffer.byteLength(t)}\0`).update(t).digest('hex'); await gravar({ esperado: { [caminho]: sha }, mudancas: [{ caminho, texto: JSON.stringify(dados, null, 2) }] }); };

const it = (id, x) => ({ id, x, m: '' });
const mapa = { nome: 'Controle de constitucionalidade', disc: 'Direito Constitucional', ci: 'd12a8', up: '2026-12-28T00:00:00Z', srs: {}, pags: [{ id: 'p1', titulo: 'Controle', w: 10, h: 10, mst: {}, at: '2026-12-28T00:00:00Z',
  ramos: [
    { id: 'r1', t: 'Controle difuso', itens: [it('i1', 'A decisão vale, em regra, só {{entre as partes}} do processo.'), it('i2', 'Qualquer {{juiz}} ou {{tribunal}} pode exercer.')] },
    { id: 'r2', t: 'Controle concentrado', itens: [it('i3', 'A ação direta é julgada pelo {{STF}}.')] },
  ],
  exp: { sig: '', at: '', bl: [{ rid: 'r1', x: 'O juiz do caso pode deixar de aplicar a lei.', e: 'Ana discute um tributo e o juiz afasta a lei só no processo dela.' }] } }] };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: FOTOS ? 2 : 1, permissions: ['notifications'] });
// o Chromium de teste não fala com o serviço de avisos: a inscrição é simulada
await ctx.addInitScript(() => {
  if (!window.PushManager) return;
  Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); // sem janela, o Chromium diz sempre "denied"
  const faz = k => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/teste', options: { applicationServerKey: k }, unsubscribe: async () => (localStorage.removeItem('t-sub'), true), toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/teste', keys: { p256dh: 'x', auth: 'y' } }) });
  PushManager.prototype.subscribe = async o => { if (o.applicationServerKey.length !== 65) throw new Error('chave inválida'); localStorage.setItem('t-sub', JSON.stringify([...o.applicationServerKey])); return faz(o.applicationServerKey.buffer); };
  PushManager.prototype.getSubscription = async () => { const k = JSON.parse(localStorage.getItem('t-sub') || 'null'); return k ? faz(new Uint8Array(k).buffer) : null; };
});
const page = await ctx.newPage();
page.setDefaultTimeout(10000);
const erros = [];
page.on('pageerror', e => erros.push(e.message));
const foto = async nome => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, nome + '.png') }); } };
const bt = n => page.getByRole('button', { name: n, exact: true });
let n = 0, falhou = 0;
const passo = async (nome, fn) => { await fn(); n++; console.log('ok   ' + nome); };
const utc = s => Date.parse(s + 'Z');
try {
  await passo('chave do servidor: sai do token, é válida e não muda', async () => {
    const k = S.chaves();
    assert.equal(Buffer.from(k.publicKey, 'base64url').length, 65);
    assert.deepEqual(S.chaves(), k);
    const wp = await import('web-push'), ec = crypto.createECDH('prime256v1'); ec.generateKeys();
    const d = wp.generateRequestDetails({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: ec.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }, 'oi', { vapidDetails: { subject: 'https://audis-lab.vercel.app', ...k } });
    assert.match(d.headers.Authorization, /^vapid t=/);
    assert.equal(S.inscricaoOk({ endpoint: 'https://exemplo.com/x', keys: { p256dh: 'a', auth: 'b' } }), false);
  });
  await passo('sem a senha no aparelho, o cartão diz onde digitar', async () => {
    await page.goto(SITE + '/'); await page.waitForURL(/dados\.html/); await page.click('#vazio'); await page.waitForSelector('main h1');
    await page.goto(SITE + '/#/cronograma');
    await page.locator('.lb a[href="dados.html#ia"]').waitFor();
  });
  await passo('liga os avisos: inscrição e horários chegam ao repositório dos dados, com a fila de perguntas', async () => {
    await page.goto(SITE + '/dados.html'); await page.fill('#ia-senha', 'senha-de-teste'); await page.click('#ia-salvar'); await page.waitForSelector('#caixa-sinc:not([hidden])');
    await page.goto(SITE + '/#/cronograma'); await page.waitForSelector('.lb');
    await page.evaluate(async m => { await (await window.claude.use('db')).doc('mapas/m1').set(m); }, mapa);
    await page.reload();
    await bt('Ligar neste aparelho').waitFor(); await foto('cartao-desligado');
    await bt('Ligar neste aparelho').click();
    await page.getByText('Lembretes às 8h, 12h e 19h').waitFor();
    await page.getByText('Mandei um aviso de teste').waitFor();
    assert.deepEqual(testes, [{ senha: 'senha-de-teste', ok: true }]);
    await foto('cartao-ligado');
    await espera(() => noRepo('lembrete/cfg') && noRepo('lembrete/fila')?.it.length, 'sincronizar');
    const f = noRepo('lembrete/fila').it;
    assert.deepEqual(f.map(x => x.r).sort(), ['r1', 'r2']);
    assert.equal(f.find(x => x.r === 'r1').q, 'A decisão vale, em regra, só ____ do processo.');
  });
  await passo('horários: no máximo três', async () => {
    await bt('Horários').click();
    assert.ok(await bt('7h').isDisabled());
    await bt('8h').click(); await espera(() => bt('7h').isEnabled(), '7h liberado'); await bt('7h').click();
    await page.getByText('Lembretes às 7h, 12h e 19h').waitFor();
    await foto('horarios');
    for (const w of [1280, 390, 360]) { await page.setViewportSize({ width: w, height: 844 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'estourou: ' + w); }
    await page.setViewportSize({ width: 390, height: 844 });
    await bt('7h').click(); await espera(() => bt('8h').isEnabled(), '8h liberado'); await bt('8h').click();
    await espera(() => String(noRepo('lembrete/cfg')?.hs) === '8,12,19', 'sincronizar os horários');
  });
  await page.goto('about:blank');

  // o servidor, no fuso de Cuiabá (UTC-4): 8h, 12h e 19h são 12h, 16h e 23h UTC
  await poe('lembrete/cfg', { ...noRepo('lembrete/cfg'), tz: 'America/Cuiaba' });
  await poe('crono/plano', { cfg: { prova: '2027-03-21', folgas: ['2027-01-06'] } });
  let avisos = [];
  const roda = (h, quando, manda) => { avisos = []; return S.lembrar({ expr: `0 ${h} * * *`, agora: utc(quando), manda: manda || (async (s, a) => avisos.push(a)) }); };
  await passo('o servidor só avisa nos horários escolhidos, mesmo disparado no fim da hora', async () => {
    assert.equal((await roda(12, '2027-01-04T12:58:30')).enviados, 1);
    const a = avisos[0];
    assert.equal(a.vez, '2027-01-04-8'); assert.match(a.b, /____/); assert.match(a.u, /^\/#\/rapido\?m=m1&p=p1&r=r[12]$/);
    assert.equal((await roda(16, '2027-01-04T17:01:00')).enviados, 1, 'passou um minuto da hora');
    const b = avisos[0]; assert.notEqual(b.u, a.u, 'a pergunta muda a cada aviso');
    assert.equal((await roda(23, '2027-01-04T23:10:00')).enviados, 1);
    for (const h of [0, 11, 13, 15, 22]) assert.equal((await roda(h, `2027-01-05T${String(h).padStart(2, '0')}:20:00`)).motivo, 'fora do horário');
  });
  await passo('não avisa em folga, depois da prova nem se já estudou naquele período', async () => {
    assert.equal((await roda(12, '2027-01-06T12:10:00')).motivo, 'folga');
    assert.equal((await roda(12, '2027-03-21T12:10:00')).motivo, 'prova');
    const f = utc('2027-01-05T13:30:00'); // 9h30 em Cuiabá
    await poe('estudo/cel-2027-01', { s: { a: { k: 'a:d12a8', dia: '2027-01-05', ini: f - 3e5, f, seg: 300 } }, x: {} });
    assert.equal((await roda(16, '2027-01-05T16:05:00')).motivo, 'já estudou');
    assert.equal((await roda(23, '2027-01-05T23:05:00')).enviados, 1, 'à noite volta a avisar');
  });
  await passo('um aparelho que falha não derruba o aviso, e a função não devolve dados', async () => {
    assert.deepEqual(await roda(12, '2027-01-07T12:10:00', async () => { throw new Error('410'); }), { enviados: 0, falhas: 1 });
    const r = await fetch(SITE + '/api/lembrete');
    assert.deepEqual(await r.json(), { ok: true });
    process.env.CRON_SECRET = 's'; assert.equal((await fetch(SITE + '/api/lembrete')).status, 401); process.env.CRON_SECRET = '';
  });

  await passo('o aviso chega com o app fechado, e o repetido é ignorado', async () => {
    await page.goto(SITE + '/#/'); await page.waitForSelector('main h1');
    const cdp = await ctx.newCDPSession(page); let reg;
    cdp.on('ServiceWorker.workerRegistrationUpdated', e => { reg ||= e.registrations[0]?.registrationId; });
    await cdp.send('ServiceWorker.enable'); await espera(() => reg, 'registro do service worker');
    const manda = a => cdp.send('ServiceWorker.deliverPushMessage', { origin: SITE, registrationId: reg, data: JSON.stringify(a) });
    // sem janela, o Chromium não deixa o service worker mostrar avisos: anota-se o que ele mostraria
    const sw = await espera(() => ctx.serviceWorkers()[0], 'service worker');
    await sw.evaluate(() => { self.vistos = []; self.registration.showNotification = async (t, o) => { self.vistos.push({ t, b: o.body, u: o.data.u, a: o.actions.map(y => y.title) }); }; });
    const vistos = () => sw.evaluate(() => self.vistos);
    const aviso = S.avisoDe({ m: 'm1', p: 'p1', r: 'r1', t: 'Controle difuso', d: 'Direito Constitucional', q: 'Só ____ do processo.' }, '2027-01-04-8');
    await manda(aviso);
    const [v] = await espera(async () => { const l = await vistos(); return l.length && l; }, 'o aviso');
    assert.deepEqual(v, { t: 'Controle difuso', b: aviso.b, u: aviso.u, a: ['Estudar agora', 'Agora não'] });
    await manda(aviso); await pausa(800);
    assert.equal((await vistos()).length, 1);
    const toca = action => sw.evaluate(([u, action]) => { const e = new Event('notificationclick'); Object.assign(e, { action, notification: { close() {}, data: { u } }, waitUntil: p => p.catch(() => {}) }); self.dispatchEvent(e); }, [aviso.u, action]);
    await toca('nao'); await pausa(500); assert.doesNotMatch(page.url(), /rapido/);
    await toca('estudar'); await page.waitForURL(/#\/rapido\?m=m1&p=p1&r=r1/);
  });
  await passo('o endereço do aviso abre na pergunta, e os cinco passos contam o tempo e as respostas', async () => {
    await page.goto('about:blank');
    await page.goto(SITE + '/#/rapido?m=m1&p=p1&r=r1');
    const D = page.locator('dialog.lb-d');
    await D.getByText('1 de 5').waitFor();
    assert.match(await D.locator('.lb-q').innerText(), /A decisão vale/);
    assert.equal(await D.getByText('entre as partes').count(), 0, 'a resposta começa escondida');
    await foto('pergunta');
    await pausa(1200);
    await bt('Ver a resposta').click(); await D.locator('mark').waitFor(); await foto('resposta');
    await bt('Lembrei').click();
    await D.getByText('Ana discute um tributo').waitFor(); await foto('explicacao');
    await bt('Continuar').click();
    for (let i = 0; i < 3; i++) { await bt('Ver a resposta').click(); await bt('Não lembrei').click(); }
    await D.getByText('Pronto, por agora está feito.').waitFor(); await foto('fim');
    const ler = c => page.evaluate(async c => (await (await window.claude.use('db')).doc(c).get()).data(), c);
    await espera(async () => (await ler('lembrete/feitos'))?.r['p1-r1'], 'marcar o ramo como visto');
    const mst = (await ler('mapas/m1')).pags[0].mst;
    assert.equal(mst['i1|0'], 'y'); assert.equal(Object.values(mst).filter(v => v === 'n').length, 3);
    for (const w of [1280, 390, 360]) { await page.setViewportSize({ width: w, height: 844 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'estourou: ' + w); }
    await bt('Mais 5 minutos').click(); await D.getByText('1 de ').waitFor();
    await bt('Fechar').click(); await page.waitForURL(/#\/cronograma/);
    const sess = await espera(async () => { const id = await page.evaluate(() => localStorage.getItem('audis:ov-aparelho')); const d = new Date(), v = await ler(`estudo/${id}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); const l = Object.values(v?.s || {}); return l.length && l; }, 'tempo guardado');
    assert.equal(sess[0].k, 'a:d12a8');
    await espera(() => page.evaluate(() => !localStorage.getItem('audis:tp-timer')), 'o cronômetro parar', 4000);
  });
  await passo('desligar tira o aparelho da lista', async () => {
    await bt('Horários').click(); await bt('Desligar neste aparelho').click(); await bt('Ligar neste aparelho').waitFor();
    await espera(() => !Object.keys(noRepo('lembrete/cfg').ap).length, 'sincronizar');
    assert.equal((await roda(12, '2027-01-08T12:10:00')).motivo, 'desligado');
  });
  assert.deepEqual(erros, []);
} catch (e) { falhou = 1; console.error('FALHOU', e, erros); await foto('falha'); console.error(await page.evaluate(() => [Notification.permission, localStorage.getItem('audis:ov-aparelho')]).catch(() => ''), noRepo('lembrete/cfg')); }
finally { await browser.close(); vercel.close(); vercel.closeAllConnections?.(); await gh.parar(); }
console.log(falhou ? 'falhou' : `${n} passos ok`);
process.exit(falhou);
