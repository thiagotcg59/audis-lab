// Teste do quadro branco de cada ramo (módulo 49): tela de tablet no Chromium, caneta com pressão e dedos simulados,
// banco local numa pasta temporária.
//   npm run test:quadro     (precisa de npm install e do Chromium do Playwright)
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audis-quadro-'));
const item = (id, x) => ({ id, x, m: '' });
const mapa = {
  nome: 'Controle de constitucionalidade', disc: 'Direito Constitucional', up: '2026-12-28T00:00:00Z', srs: {},
  pags: [{ id: 'p1', titulo: 'Controle', w: 10, h: 10, mst: {}, at: '2026-12-28T00:00:00Z',
    ramos: [
      { id: 'r1', t: 'Controle difuso', itens: [item('i1', 'Qualquer juiz ou tribunal pode exercer o controle {{difuso}}.')] },
      { id: 'r2', t: 'Controle concentrado', itens: [item('i2', 'A ação direta é julgada pelo {{STF}}.')] },
    ],
    exp: { sig: '', at: '', bl: [{ rid: 'r1', x: 'O juiz do caso pode deixar de aplicar a lei que contraria a Constituição.', e: 'Ana discute um tributo na Justiça e o juiz afasta a lei só no processo dela.' }] } }],
};
fs.mkdirSync(path.join(tmp, 'db/mapas'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'db/mapas/m1.json'), JSON.stringify(mapa));
const PORT = String(6600 + Math.floor(Math.random() * 300));
const srv = spawn(process.execPath, [path.join(raiz, 'dev/server.mjs')], { env: { ...process.env, PORT, AUDIS_DADOS: tmp, ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', AUDIS_IA: '' }, stdio: 'pipe' });
await new Promise((ok, no) => { srv.stdout.on('data', d => String(d).includes('http://') && ok()); srv.on('exit', c => no(new Error('servidor saiu: ' + c))); });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: FOTOS ? 2 : 1 });
const page = await ctx.newPage();
const erros = [];
page.on('pageerror', e => erros.push(e.message));
const cdp = await ctx.newCDPSession(page);
const pausa = ms => new Promise(r => setTimeout(r, ms));
const arq = path.join(tmp, 'db/lousa/p1-r1.json');
const disco = () => (fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')).tr : []);
const espera = async (fn, oque) => { for (let i = 0; i < 50; i++) { if (await fn()) return; await pausa(100); } assert.fail('não aconteceu: ' + oque); };
const nTr = n => espera(() => disco().length === n, `${n} traço(s) salvos (há ${disco().length})`);
const Q = page.locator('dialog.qb');
const bot = nome => Q.getByRole('button', { name: nome, exact: true });
const area = () => Q.locator('svg.qb-tela').boundingBox();
const zoom = async () => parseInt(await Q.locator('.qb-pct').innerText(), 10);
// pts em relação ao canto da área; a força cresce ao longo do traço
const caneta = async pts => {
  const a = await area(), ev = (type, [x, y], i) => cdp.send('Input.dispatchMouseEvent', { type, x: a.x + x, y: a.y + y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force: 0.2 + 0.7 * (i / pts.length) });
  await ev('mousePressed', pts[0], 0);
  for (let i = 1; i < pts.length; i++) await ev('mouseMoved', pts[i], i);
  await ev('mouseReleased', pts.at(-1), pts.length);
};
const dedos = async quadros => {
  const a = await area(), P = q => q.map(([x, y], id) => ({ x: a.x + x, y: a.y + y, id }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: P(quadros[0]) });
  for (const q of quadros.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: P(q) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const linha = (x0, y0, x1, y1, n = 12) => Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
const onda = (x0, y, n = 60) => Array.from({ length: n }, (_, i) => [x0 + i * 4, y + 22 * Math.sin(i / 3)]);
const foto = async nome => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, nome + '.png') }); } };
const abreExp = async () => {
  await page.goto(`http://127.0.0.1:${PORT}/#/mapas?m=m1`);
  await page.getByRole('button', { name: /^Explicações/ }).first().click();
  await page.locator('.qb-abrir').first().waitFor();
};
const passo = async (nome, fn) => { await fn(); console.log('ok   ' + nome); };
let falhou = 0;
try {
  await abreExp();
  await passo('cada ramo tem o seu botão e o quadro abre em tela cheia', async () => {
    assert.equal(await page.locator('.qb-abrir').count(), 2);
    await page.locator('.qb-abrir').first().click();
    const b = await Q.boundingBox();
    assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 820, 1180]);
    assert.match(await Q.locator('.qb-nome').innerText(), /Controle difuso/);
  });
  await passo('o texto do ramo aparece junto do quadro, e dá para esconder', async () => {
    const t = Q.locator('.qb-texto');
    for (const x of [/deixar de aplicar a lei/, /Ana discute um tributo/, /Qualquer juiz ou tribunal/]) assert.match(await t.innerText(), x);
    let b = await t.boundingBox(), a = await area();
    assert.ok(b.y + b.height <= a.y + 1 && a.height > 500, 'em pé: texto em cima');
    await page.setViewportSize({ width: 1180, height: 820 });
    b = await t.boundingBox(); a = await area();
    assert.ok(b.x + b.width <= a.x + 1 && a.width > 700, 'deitado: texto à esquerda');
    await page.setViewportSize({ width: 820, height: 1180 });
    await bot('Esconder o texto').click();
    assert.equal(await t.count(), 0);
    await bot('Mostrar o texto').click();
    await t.waitFor();
  });
  await passo('antes de aparecer uma caneta, o dedo desenha', async () => {
    await dedos(linha(60, 60, 260, 60).map(p => [p]));
    await nTr(1);
  });
  await passo('caneta, lápis com pressão, marca-texto e formas são salvos', async () => {
    await caneta(onda(60, 140)); await nTr(2);
    await bot('Lápis').click(); await caneta(onda(360, 140)); await nTr(3);
    assert.ok(new Set(disco()[2].p).size > 2, 'a força varia');
    await bot('Marca-texto').click(); await caneta(linha(60, 60, 260, 62)); await nTr(4);
    await bot('Formas').click();
    let n = 4;
    for (const [nome, x] of [['Linha', 60], ['Seta', 230], ['Retângulo', 400], ['Elipse', 570]]) {
      await bot(nome).click(); await caneta(linha(x, 260, x + 130, 340)); await nTr(++n);
    }
    assert.deepEqual(disco().map(s => s.t + (s.f || '')), ['p', 'p', 'l', 'm', 'fl', 'fs', 'fr', 'fo']);
    await foto('quadro-tablet-em-pe');
  });
  await passo('com a caneta em uso, o dedo move e dois dedos aproximam, sem desenhar', async () => {
    const g = () => Q.locator('svg.qb-tela > g').getAttribute('transform');
    assert.match(await g(), /translate\(0 0\)/);
    await dedos(linha(300, 600, 400, 650).map(p => [p]));
    assert.match(await g(), /translate\(100 50\) scale\(1\)/);
    await dedos(linha(0, 0, 100, 0).map(([d]) => [[350 - d, 600], [450 + d, 600]]));
    assert.equal(await zoom(), 300);
    await pausa(300);
    assert.equal(disco().length, 8);
  });
  await passo('com zoom, o traço fica onde a caneta passou', async () => {
    await bot('Caneta').click();
    await caneta(linha(200, 700, 500, 700)); await nTr(9);
    const a = await area(), b = await Q.locator('svg.qb-tela > g > g').nth(1).locator('path').last().boundingBox();
    assert.ok(Math.abs(b.x - a.x - 200) < 12 && Math.abs(b.x + b.width - a.x - 500) < 12, JSON.stringify(b));
    await bot('Desfazer').click(); await nTr(8);
    await bot('Refazer').click(); await nTr(9);
    await bot('Desfazer').click(); await nTr(8);
    await bot('Ver tudo').click();
    assert.equal(await zoom(), 100);
  });
  await passo('a borracha apaga o traço tocado e um gesto é um passo do Desfazer', async () => {
    const r = await Q.locator('svg.qb-tela > g > g').nth(1).locator('path').nth(2).boundingBox(), a = await area();
    const [x, y] = [r.x - a.x, r.y - a.y + r.height / 2]; // a onda da caneta
    await bot('Borracha').click();
    await caneta(linha(x + 60, y - 40, x + 60, y + 40)); await nTr(7);
    await bot('Desfazer').click(); await nTr(8);
  });
  await passo('fechar e reabrir mantém o quadro; o do outro ramo é separado', async () => {
    await bot('Fechar').click();
    assert.match(await page.locator('.qb-abrir').first().innerText(), /com anotações/);
    await foto('explicacoes-tablet');
    await page.locator('.qb-abrir').nth(1).click();
    assert.match(await Q.locator('.qb-dica').innerText(), /Escreva ou desenhe/);
    await page.keyboard.press('Escape');
    await page.reload(); await abreExp();
    await page.locator('.qb-abrir').first().click();
    await espera(async () => (await Q.locator('svg.qb-tela > g > g path').count()) === 8, 'traços de volta');
  });
  await passo('nada estoura a largura em 1180, 390 e 360 px', async () => {
    for (const [w, h] of [[1180, 820], [390, 844], [360, 740]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const f of ['Lápis', 'Formas']) {
        await bot(f).click();
        assert.ok(await Q.evaluate(d => d.scrollWidth <= d.clientWidth), `${w}px, ${f}`);
        assert.ok((await area()).height > 180, `${w}px, ${f}: sobra espaço para desenhar`);
      }
      await foto('quadro-' + w);
    }
    await page.setViewportSize({ width: 820, height: 1180 });
  });
  await passo('falha ao salvar avisa e tenta de novo sozinha', async () => {
    await page.route('**/__db/set', r => r.abort());
    await bot('Caneta').click(); await caneta(linha(100, 800, 300, 800));
    await Q.getByRole('alert').waitFor();
    assert.equal(disco().length, 8);
    await page.unroute('**/__db/set');
    for (let i = 0; i < 2 && disco().length !== 9; i++) await pausa(5000);
    await nTr(9);
    await espera(async () => !(await Q.getByRole('alert').count()), 'aviso some');
  });
  await passo('quadro de ramo que saiu da página continua acessível', async () => {
    await bot('Fechar').click();
    await page.evaluate(async () => { const db = await window.claude.use('db'), d = db.doc('mapas/m1'), m = (await d.get()).data(); m.pags[0].ramos[0].id = 'r9'; await d.set(m); });
    await page.getByText('Quadros de ramos que não estão mais nesta página:').waitFor();
    await page.getByRole('button', { name: '✎ Controle difuso', exact: true }).click();
    await espera(async () => (await Q.locator('svg.qb-tela > g > g path').count()) === 9, 'traços do ramo antigo');
    assert.equal(await Q.locator('.qb-texto').count(), 0);
    await bot('Apagar tudo').click(); await bot('Apagar').click();
    await espera(() => !fs.existsSync(arq), 'documento apagado');
    await bot('Desfazer').click(); await nTr(9);
    await bot('Fechar').click();
  });
  await passo('excluir o mapa apaga os quadros dele', async () => {
    await page.getByRole('button', { name: /^Mais/ }).click();
    await page.getByRole('button', { name: 'Excluir o mapa', exact: true }).click();
    await page.locator('.qd-btn.danger', { hasText: 'Excluir o mapa' }).click();
    await espera(() => !fs.existsSync(arq), 'quadro apagado junto');
  });
  assert.deepEqual(erros, []);
} catch (e) {
  falhou = 1; console.error('FALHA', e); await foto('falha');
  if (erros.length) console.error('erros na página:', erros);
} finally {
  await browser.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(falhou ? '\nCom falha.' : '\nTudo certo.');
process.exit(falhou);
