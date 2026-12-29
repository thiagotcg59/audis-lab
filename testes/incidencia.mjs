// Teste da incidência do ramo por banca (módulo 44): relatório e resposta do Claude simulados, banco local numa pasta temporária.
//   npm run test:incidencia     (precisa de npm install e do Chromium do Playwright)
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audis-incidencia-'));
const grava = (doc, x) => { const f = path.join(tmp, 'db', doc + '.json'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x)); };
const ramo = (n, t) => ({ id: 'r' + n, t, itens: [{ id: 'i' + n, x: `Afirmação do ramo {{${n}}}.`, m: '' }] });
// a página já foi calculada pelo relatório, antes de existir a divisão por banca
grava('mapas/m1', { nome: 'Controle de constitucionalidade', disc: 'Direito Constitucional', ci: 'd9a10', up: '2026-12-28T00:00:00Z', srs: {},
  pags: [{ id: 'p1', titulo: 'Controle', w: 10, h: 10, mst: {}, at: '2026-12-28T00:00:00Z',
    ramos: [ramo(1, 'Controle difuso'), ramo(2, 'Controle concentrado'), ramo(3, 'Cláusula de reserva de plenário')],
    inc: { at: '2026-12-28T00:00:00Z', tot: 0, rt: 60, r: { r1: { n: 20, c: '#1d6fa5', f: 'pdf' } }, i: {} } }] });
grava('pdfs/x1', { aid: 'd9a10', nome: 'Relatório de estudo', asset: '', bytes: 10, pags: 1, tx: 1, at: '2026-12-28T00:00:00Z', chat: [] });
grava('pdftxt/x1t0', { p: ['Relatório: incidência por banca e sub-tema.'], de: 0 });
const resposta = { total: 60,
  bancas: [{ banca: 'FGV', questoes: 30 }, { banca: 'FCC', questoes: 18 }, { banca: 'CESPE', questoes: 4 }, { banca: 'Cebraspe', questoes: 6 }],
  ramos: [
    { r: 1, questoes: 20, bancas: [{ banca: 'FCC', questoes: 5 }, { banca: 'FGV', questoes: 12 }, { banca: 'CESPE/CEBRASPE', questoes: 1 }], itens: [{ i: 1, vezes: 8 }] },
    { r: 2, questoes: 10, bancas: [{ banca: 'FGV', questoes: 9 }, { banca: 'FCC', questoes: 9 }], itens: [] }, // soma errada: a divisão não vale
    { r: 3, questoes: 4, bancas: [{ banca: 'VUNESP', questoes: 4 }], itens: [] }, // banca sem total no relatório
  ] };
const PORT = String(7000 + Math.floor(Math.random() * 300));
const srv = spawn(process.execPath, [path.join(raiz, 'dev/server.mjs')], { env: { ...process.env, PORT, AUDIS_DADOS: tmp, ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', AUDIS_IA: '' }, stdio: 'pipe' });
await new Promise((ok, no) => { srv.stdout.on('data', d => String(d).includes('http://') && ok()); srv.on('exit', c => no(new Error('servidor saiu: ' + c))); });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
page.setDefaultTimeout(10000);
const erros = [], pedidos = [];
let falhar = false;
page.on('pageerror', e => erros.push(e.message));
await page.route('**/__config', r => r.fulfill({ json: { sample: true, images: false } }));
await page.route('**/__sample', r => {
  pedidos.push(r.request().postData());
  return falhar ? r.fulfill({ status: 503, json: { code: 'unavailable', message: 'fora do ar' } }) : r.fulfill({ json: { text: JSON.stringify(resposta), calls: [] } });
});
const disco = () => JSON.parse(fs.readFileSync(path.join(tmp, 'db/mapas/m1.json'), 'utf8')).pags[0].inc;
const espera = async (fn, oque) => { for (let i = 0; i < 80; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 100)); } assert.fail('não aconteceu: ' + oque); };
const url = `http://127.0.0.1:${PORT}/#/mapas`;
const linhas = async () => (await page.locator('.in-bancas').allInnerTexts()).map(t => t.split('\n').map(x => x.trim()));
const foto = async nome => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, nome + '.png') }); } };
const passo = async (nome, fn) => { await fn(); console.log('ok   ' + nome); };
let falhou = 0;
try {
  await passo('se o relatório falha, os números que a página já tinha ficam', async () => {
    falhar = true;
    await page.goto(url + '?m=m1');
    await page.getByRole('button', { name: /^Ramos/ }).first().click();
    await page.getByText('Para ver por banca, calcule a incidência de novo.').waitFor();
    await page.getByRole('button', { name: '✦ Calcular incidência de novo' }).click();
    await page.locator('.understood-error').first().waitFor();
    assert.equal(disco().r.r1.n, 20);
    falhar = false;
  });
  await passo('a tela Mapas separa por banca só as páginas antigas', async () => {
    await page.goto('about:blank');
    await page.goto(url);
    const b = page.getByRole('button', { name: '✦ Separar por banca 1 página' });
    await b.click();
    await espera(() => disco().bt, 'incidência gravada com as bancas');
    await page.getByText('Pronto. 1 página com incidência').waitFor();
    assert.equal(await b.count(), 0);
    assert.match(pedidos.at(-1), /bancas/);
  });
  await passo('grava as bancas em ordem, junta os nomes iguais e descarta soma impossível', async () => {
    const inc = disco();
    assert.deepEqual(inc.bt, [{ b: 'FGV', n: 30 }, { b: 'FCC', n: 18 }, { b: 'CEBRASPE', n: 10 }]);
    assert.deepEqual(inc.r.r1.b, [{ b: 'FGV', n: 12 }, { b: 'FCC', n: 5 }, { b: 'CEBRASPE', n: 1 }]);
    assert.equal(inc.r.r2.n, 10);
    assert.equal(inc.r.r2.b, undefined);
    assert.equal(inc.r.r1.c, '#1d6fa5');
  });
  const certo = [['FGV 12 de 30 · 40%', 'FCC 5 de 18 · 28%', 'CEBRASPE 1 de 10 · 10%', 'Sem banca identificada 2'], ['VUNESP 4']];
  for (const width of [1280, 390, 360]) await passo(`abas Ramos e Explicações mostram as bancas (${width} px)`, async () => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('about:blank');
    await page.goto(url + '?m=m1');
    for (const aba of ['Ramos', 'Explicações']) {
      await page.getByRole('button', { name: new RegExp('^' + aba) }).first().click();
      await page.locator('.in-bancas').first().waitFor();
      assert.deepEqual(await linhas(), certo);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a página estourou a largura');
      if (aba === 'Ramos') await page.getByText('Questões do relatório por banca: FGV 30, FCC 18, CEBRASPE 10.').waitFor();
      await page.locator('.in-bancas').first().evaluate(e => e.scrollIntoView({ block: 'center' }));
      await foto(`${aba === 'Ramos' ? 'ramos' : 'explicacoes'}-${width}`);
    }
  });
  assert.deepEqual(erros, []);
} catch (e) { falhou = 1; console.log('FALHA ' + (e.stack || e)); await foto('falha'); }
finally { await browser.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(falhou ? '\nFalhou.' : '\nTudo certo.');
process.exit(falhou);
