// Teste do cronômetro de estudo (módulo 48): relógio simulado no Chromium, banco local numa pasta temporária.
//   npm run test:tempo     (precisa de npm install e do Chromium do Playwright)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const FOTOS = process.env.AUDIS_FOTOS || null; // pasta para guardar imagens das telas (opcional)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audis-tempo-'));
const PORT = String(6200 + Math.floor(Math.random() * 300));
const srv = spawn(process.execPath, [path.join(raiz, 'dev/server.mjs')], { env: { ...process.env, PORT, AUDIS_DADOS: tmp, ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', AUDIS_IA: '' }, stdio: 'pipe' });
await new Promise((ok, no) => { srv.stdout.on('data', d => String(d).includes('http://') && ok()); srv.on('exit', c => no(new Error('servidor saiu: ' + c))); });
const URL0 = `http://127.0.0.1:${PORT}/#`;
const A = 'd9a10', B = 'd9a11';

// tempo de estudo de outro aparelho, em outros dias
const dirE = path.join(tmp, 'db/estudo');
fs.mkdirSync(dirE, { recursive: true });
const INICIO = new Date('2026-12-27T15:00:00');
const outro = { s: {}, x: {} };
[['d9a10', 1, 50], ['d9a11', 1, 35], ['d1a1', 2, 60], ['d1a2', 4, 25], ['d9a10', 5, 90], ['d3a1', 6, 40], ['d3a2', 20, 45]].forEach(([a, dias, min], i) => {
  const f = INICIO.getTime() - dias * 864e5, d = new Date(f);
  outro.s['o' + i] = { k: 'a:' + a, n: 'x', d: 'y', dia: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, ini: f - min * 6e4, f, seg: min * 60, c: 1 };
});
fs.writeFileSync(path.join(dirE, 'celular1-2026-12.json'), JSON.stringify(outro));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
const page = await ctx.newPage();
const erros = [];
page.on('pageerror', e => erros.push(e.message));
page.on('dialog', d => d.accept());
await page.clock.install({ time: INICIO });

const pausa = ms => new Promise(r => setTimeout(r, ms));
const passa = async s => { await page.clock.runFor(s * 1000); await pausa(150); };
const abre = async rota => { await page.evaluate(r => { location.hash = r; }, rota); await passa(5); };
const mexe = () => page.mouse.move(300 + Math.random() * 100, 500);
const clica = async t => { await page.locator('.tp-b').getByRole('button', { name: t, exact: true }).click(); await passa(1); };
const barra = () => page.locator('.tp-b').innerText();
// sessões gravadas em disco por este aparelho
const disco = () => fs.readdirSync(dirE).filter(f => !f.startsWith('celular1')).flatMap(f => Object.values(JSON.parse(fs.readFileSync(path.join(dirE, f))).s));
const segDe = k => disco().filter(s => s.k === k).reduce((a, s) => a + s.seg, 0);
const perto = (v, alvo, folga = 8) => assert.ok(Math.abs(v - alvo) <= folga, `${v} devia ser perto de ${alvo}`);
const foto = async nome => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, nome + '.png') }); } };
let n = 0;
const passo = async (nome, fn) => { await fn(); n++; console.log('ok   ' + nome); };
let falhou = 0;
try {
  await page.goto(URL0 + '/');
  await passa(5);
  await passo('sem tópico na tela e sem cronômetro ligado, a barra não aparece', async () => assert.equal(await page.locator('.tp-b').count(), 0));

  await passo('conta no tópico, pausa e guarda no banco; pausado não conta', async () => {
    await abre('/assunto?a=' + A);
    assert.match(await barra(), /total 2 h 20 min/);
    await foto('barra-parada-1280');
    await clica('Iniciar');
    await passa(600); await mexe();
    await foto('barra-ligada-1280');
    await clica('Pausar');
    perto(segDe('a:' + A), 600);
    await passa(300);
    perto(segDe('a:' + A), 600);
    assert.match(await barra(), /Em pausa/);
  });

  await passo('abrir outro tópico passa a contar nele; numa tela sem tópico continua no último', async () => {
    await clica('Continuar');
    await passa(60); await mexe();
    await abre('/assunto?a=' + B);
    await passa(120); await mexe();
    await abre('/edital');
    assert.ok(await page.locator('.tp-b.on').count());
    await passa(60); await mexe();
    await abre('/assunto?a=' + A);
    await passa(60);
    await clica('Concluir');
    assert.match(await barra(), /Estudo salvo/);
    perto(segDe('a:' + A), 730, 15);
    perto(segDe('a:' + B), 190, 15);
    assert.equal(disco().filter(s => s.k === 'a:' + A).length, 1, 'voltar logo ao tópico continua a mesma sessão');
  });

  await passo('recarregar a página não perde nem duplica tempo', async () => {
    await abre('/assunto?a=' + B);
    const antes = segDe('a:' + B);
    await clica('Iniciar');
    await passa(100); await mexe();
    await page.reload(); await passa(100); await mexe();
    await clica('Concluir');
    perto(segDe('a:' + B) - antes, 201, 15);
  });

  await passo('duas abas do app dividem o mesmo cronômetro', async () => {
    const antes = segDe('a:' + B);
    await clica('Iniciar');
    const p2 = await ctx.newPage(); // o relógio simulado é o mesmo nas duas
    await p2.goto(URL0 + '/edital'); await pausa(1000);
    await passa(5);
    assert.ok(await p2.locator('.tp-b.on').count(), 'a segunda aba mostra o cronômetro ligado');
    await passa(200);
    const [h1, h2] = await Promise.all([page, p2].map(p => p.evaluate(() => Date.now())));
    await p2.close();
    await page.bringToFront(); await mexe();
    await clica('Concluir');
    perto(segDe('a:' + B) - antes, 207 + Math.max(0, h2 - h1) / 1000, 15); // os dois relógios simulados não ficam iguais: a diferença entra uma vez só
  });

  await passo('mais de uma hora sem mexer: para, pergunta e só conta se o aluno disser que sim', async () => {
    await abre('/assunto?a=' + A);
    const antes = segDe('a:' + A);
    await clica('Iniciar');
    await passa(60); await mexe(); await passa(2);
    await page.clock.fastForward(3 * 3600 * 1000); await passa(2);
    assert.match(await barra(), /3 h 00 min sem mexer/);
    perto(segDe('a:' + A) - antes, 62);
    await foto('pergunta-1280');
    await clica('Não contar');
    perto(segDe('a:' + A) - antes, 62);
    await clica('Continuar');
    await passa(5); await mexe(); await passa(2);
    await page.clock.fastForward(2 * 3600 * 1000); await passa(2);
    await clica('Sim, contar');
    await clica('Concluir');
    perto(segDe('a:' + A) - antes, 7270, 15);
  });

  await passo('o Material, os mapas e a teoria levam ao assunto do edital', async () => {
    await page.evaluate(async a => { await (await window.claude.use('db')).doc('mapas/m1').set({ nome: 'Mapa', disc: 'X', ci: a, pags: [] }); }, A);
    await page.evaluate(async () => { await (await window.claude.use('db')).doc('mapas/m2').set({ nome: 'Mapa solto', disc: 'Direito Penal', pags: [] }); });
    await passa(1);
    await passa(10);
    const nome = async rota => { await abre(rota); return page.locator('.tp-b .tp-txt b').innerText(); };
    const deA = await nome('/assunto?a=' + A);
    assert.equal(await nome('/mapas?m=m1'), deA);
    assert.equal(await nome('/teoria?m=m1'), deA);
    assert.equal(await nome('/mapas?m=m2'), 'Mapa solto');
    for (const r of ['/material', '/professor']) assert.ok(await nome(r), r);
  });

  await passo('Desempenho soma por matéria e por tópico, de todos os aparelhos, e deixa excluir uma sessão', async () => {
    await abre('/desempenho');
    const q = page.locator('.tp-e');
    assert.equal(await q.locator('.tp-mat').count(), 3);
    for (const l of [1280, 390, 360]) {
      await page.setViewportSize({ width: l, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'estourou a largura: ' + l);
      if (FOTOS) await page.locator('.tp-e').screenshot({ path: path.join(FOTOS, `desempenho-${l}.png`) });
    }
    await q.getByRole('button', { name: 'Tudo' }).click(); await passa(1);
    assert.equal(await q.locator('.ov-g-plot button').count(), 12);
    if (FOTOS) await q.screenshot({ path: path.join(FOTOS, 'desempenho-tudo-360.png') });
    await q.getByText('Últimas sessões').click();
    const total = () => q.locator('.tp-nums strong').nth(1).innerText();
    const antes = await total(), k = await q.locator('.tp-ult li').count();
    await q.locator('.tp-ult li').last().getByRole('button').click(); await passa(1);
    assert.equal(await q.locator('.tp-ult li').count(), k - 1);
    assert.notEqual(await total(), antes);
  });

  await passo('no celular a barra fica presa abaixo do menu e não estoura', async () => {
    await page.setViewportSize({ width: 360, height: 780 });
    await abre('/assunto?a=' + A);
    await clica('Iniciar');
    await page.evaluate(() => window.scrollTo(0, 500)); await passa(3);
    const [m, b] = [await page.locator('.sidebar').boundingBox(), await page.locator('.tp-b').boundingBox()];
    assert.ok(Math.abs(b.y - (m.y + m.height)) <= 1 && m.y === 0, JSON.stringify([m, b]));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await foto('barra-360');
  });
  assert.deepEqual(erros, []);
} catch (e) {
  falhou = 1;
  console.log('FALHA depois de ' + n + ' passos: ' + (e.stack || e));
  await foto('falha');
} finally {
  await browser.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true });
}
if (!falhou) console.log(`\nTudo certo: ${n} passos.`);
process.exit(falhou);
