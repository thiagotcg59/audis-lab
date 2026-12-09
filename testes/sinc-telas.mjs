// Teste da sincronização pelas telas: dois "celulares" (o site de site/, com service worker) e o
// servidor do computador, todos ligados a um GitHub simulado. Não usa a pasta dados/ nem a internet.
//   npm run test:sinc-telas     (precisa de npm install e do Chromium do Playwright)
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { githubSimulado } from './github-simulado.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const FOTOS = process.env.AUDIS_FOTOS || null; // pasta para guardar imagens das telas (opcional)
const gh = githubSimulado();
Object.assign(process.env, { AUDIS_GIT_API: await gh.iniciar(), AUDIS_GIT_TOKEN: 'token-de-teste', AUDIS_GIT_REPO: 'aluno/audis-dados', AUDIS_SENHA: 'senha-de-teste', ANTHROPIC_API_KEY: '', ELEVENLABS_API_KEY: '', GOOGLE_TTS_API_KEY: '' });

await new Promise((ok, no) => spawn(process.execPath, [path.join(raiz, 'scripts/build-pages.mjs')], { stdio: 'ignore' }).on('exit', c => (c ? no(new Error('build-pages falhou')) : ok())));
const funcoes = { config: (await import('../api/config.js')).default, sinc: (await import('../api/sinc.js')).default };
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', webmanifest: 'application/manifest+json' };
// Faz o papel do Vercel: serve site/ e chama as funções de api/.
const vercel = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const m = /^\/api\/(\w+)$/.exec(url.pathname);
  if (m && funcoes[m[1]]) {
    const ch = []; for await (const c of req) ch.push(c);
    try { req.body = JSON.parse(Buffer.concat(ch).toString('utf8') || '{}'); } catch { req.body = {}; }
    res.status = s => { res.statusCode = s; return res; };
    res.json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    return funcoes[m[1]](req, res);
  }
  const f = path.join(raiz, 'site', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
  if (!f.startsWith(path.join(raiz, 'site')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<h1>404</h1>'); }
  res.writeHead(200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(ok => vercel.listen(0, '127.0.0.1', ok));
const SITE = 'http://127.0.0.1:' + vercel.address().port;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audis-sinc-telas-'));
const PORT = String(5800 + Math.floor(Math.random() * 300));
const pc = spawn(process.execPath, [path.join(raiz, 'dev/server.mjs')], { env: { ...process.env, PORT, AUDIS_DADOS: path.join(tmp, 'dados') }, stdio: 'pipe' });
await new Promise((ok, no) => { pc.stdout.on('data', d => String(d).includes('http://') && ok()); pc.on('exit', c => no(new Error('servidor saiu: ' + c))); });

const browser = await chromium.launch();
const espera = async (fn, ms = 20000, oque = 'condição') => { const fim = Date.now() + ms; for (;;) { if (await fn()) return; if (Date.now() > fim) throw new Error('não aconteceu a tempo: ' + oque); await new Promise(r => setTimeout(r, 250)); } };
const foto = async (page, nome) => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, nome + '.png'), fullPage: true }); } };
const gravar = (page, caminho, dados) => page.evaluate(async ([c, d]) => { await (await window.claude.use('db')).doc(c).set(d); }, [caminho, dados]);
const semEstouro = async (page, nome) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'estourou a largura: ' + nome);
let n = 0;
const passo = async (nome, fn) => { await fn(); n++; console.log('ok   ' + nome); };
const erros = [];
const novoCelular = async largura => {
  const ctx = await browser.newContext({ viewport: { width: largura, height: 780 }, deviceScaleFactor: FOTOS ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => erros.push(e.message));
  return page;
};
const senha = async page => { await page.fill('#ia-senha', 'senha-de-teste'); await page.click('#ia-salvar'); await page.waitForSelector('#caixa-sinc:not([hidden])'); };

try {
  const c1 = await novoCelular(390), c2 = await novoCelular(360);

  await passo('celular 1: começa com o acervo de exemplo, põe a senha e envia tudo', async () => {
    await c1.goto(SITE + '/');
    await c1.waitForURL(/dados\.html/);
    await c1.click('#vazio');
    await c1.waitForSelector('main h1');
    await c1.waitForTimeout(2500);
    await gravar(c1, 'mapas/m1', { nome: 'Mapa do celular 1', disc: 'Direito Tributário', pags: [] });
    await c1.goto(SITE + '/dados.html');
    await senha(c1);
    await semEstouro(c1, 'dados.html 390');
    await foto(c1, 'dados-390');
    await c1.click('#sinc-agora');
    await espera(async () => /Pronto: \d+ enviado/.test(await c1.textContent('#msg')), 20000, 'envio inicial');
    const f = gh.arquivos();
    assert.ok(f['db/mapas/m1.json'] && Object.keys(f).some(p => p.startsWith('db/pages/')), 'acervo e mapa no repositório');
    assert.ok(!Object.keys(f).some(p => /^db\/(meta|journal)\//.test(p)));
  });

  await passo('celular 2: sem dados, põe a senha e recebe tudo sozinho', async () => {
    await c2.goto(SITE + '/');
    await c2.waitForURL(/dados\.html/);
    await senha(c2);
    await espera(async () => /recebido/.test(await c2.textContent('#msg')), 20000, 'recebimento inicial');
    await semEstouro(c2, 'dados.html 360');
    await c2.goto(SITE + '/#/mapas');
    await c2.waitForSelector('text=Mapa do celular 1');
    await espera(async () => /Sincronizado às/.test(await c2.textContent('.rodape-dados')), 15000, 'rodapé do celular 2');
    await semEstouro(c2, 'app 360');
    await foto(c2, 'app-360');
  });

  await passo('celular 1 grava no app: sobe sozinho em poucos segundos', async () => {
    await c1.goto(SITE + '/#/mapas');
    await c1.waitForSelector('text=Mapa do celular 1');
    await gravar(c1, 'mapas/m2', { nome: 'Mapa criado depois', disc: 'Contabilidade', pags: [] });
    await espera(async () => !!gh.arquivos()['db/mapas/m2.json'], 20000, 'envio automático');
    await espera(async () => /Sincronizado às/.test(await c1.textContent('.rodape-dados')), 10000, 'rodapé do celular 1');
  });

  await passo('celular 2, com o app aberto: o mapa novo aparece sem recarregar', async () => {
    await c2.waitForTimeout(10500);
    await c2.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // como voltar para o app
    await c2.waitForSelector('text=Mapa criado depois', { timeout: 15000 });
  });

  await passo('computador: pasta vazia recebe tudo ao abrir e mostra o estado no rodapé', async () => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    page.on('pageerror', e => erros.push(e.message));
    await page.goto(`http://127.0.0.1:${PORT}/#/mapas`);
    await page.waitForSelector('text=Mapa criado depois', { timeout: 20000 });
    assert.ok(fs.existsSync(path.join(tmp, 'dados', 'db', 'mapas', 'm2.json')));
    await espera(async () => /Sincronizado às/.test((await page.textContent('.rodape-dados')) || ''), 10000, 'rodapé do computador');
    await semEstouro(page, 'computador 1280');
    await gravar(page, 'mapas/m3', { nome: 'Mapa do computador', disc: 'Auditoria', pags: [] });
    await espera(async () => !!gh.arquivos()['db/mapas/m3.json'], 20000, 'envio do computador');
    await foto(page, 'computador-1280');
  });

  await passo('celular 1 recebe o que foi feito no computador ao abrir o app', async () => {
    await c1.goto(SITE + '/dados.html');
    await c1.goto(SITE + '/#/mapas');
    await c1.waitForSelector('text=Mapa do computador', { timeout: 20000 });
  });

  await passo('sem internet: a mudança fica guardada e sobe quando a internet volta', async () => {
    await c1.context().setOffline(true); // vale também para o service worker, que é quem fala com api/sinc
    await gravar(c1, 'mapas/m4', { nome: 'Mapa feito sem internet', disc: 'Auditoria', pags: [] });
    await espera(async () => /Não sincronizou|para enviar/.test(await c1.textContent('.rodape-dados')), 15000, 'aviso de pendência');
    assert.ok(!gh.arquivos()['db/mapas/m4.json']);
    await foto(c1, 'app-390-sem-internet');
    await c1.waitForTimeout(9000);
    assert.ok(!gh.arquivos()['db/mapas/m4.json']);
    await c1.context().setOffline(false);
    await c1.evaluate(() => window.dispatchEvent(new Event('online')));
    await espera(async () => !!gh.arquivos()['db/mapas/m4.json'], 45000, 'envio depois de voltar');
  });

  assert.deepEqual(erros, [], 'erros nas páginas');
  console.log(`\n${n} verificações passaram.`);
} finally {
  await browser.close(); pc.kill(); vercel.close(); await gh.parar();
  fs.rmSync(tmp, { recursive: true, force: true });
}
