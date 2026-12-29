// Teste dos vídeos do assunto (módulo 50), com o Google Drive simulado e o banco local numa pasta temporária.
//   npm run test:videos     (precisa de npm install e do Chromium do Playwright)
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audis-videos-'));
const PORT = String(6900 + Math.floor(Math.random() * 300));
const srv = spawn(process.execPath, [path.join(raiz, 'dev/server.mjs')], { env: { ...process.env, PORT, AUDIS_DADOS: tmp, ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', AUDIS_IA: '' }, stdio: 'pipe' });
await new Promise((ok, no) => { srv.stdout.on('data', d => String(d).includes('http://') && ok()); srv.on('exit', c => no(new Error('servidor saiu: ' + c))); });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
const pedidos = [];
await ctx.route('https://drive.google.com/**', r => { pedidos.push(r.request().url()); return r.fulfill({ contentType: 'text/html', body: '<body style="background:#222;color:#fff;font:20px Arial;display:grid;place-items:center;height:95vh">Player do Drive (simulado)</body>' }); });
const page = await ctx.newPage();
const erros = [];
page.on('pageerror', e => erros.push(e.message));
page.on('dialog', d => d.accept());
const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz_-0123', ID2 = '0B1234567890abcdefghijklmn';
const pasta = path.join(tmp, 'db/videos');
const disco = () => (fs.existsSync(pasta) ? fs.readdirSync(pasta).map(f => JSON.parse(fs.readFileSync(path.join(pasta, f), 'utf8'))) : []);
const C = page.locator('.vd-cartao'), D = page.locator('dialog.vd');
const bot = nome => C.getByRole('button', { name: nome, exact: true });
const link = C.getByLabel('Link do vídeo no Google Drive'), nome = C.getByLabel('Nome da aula');
const foto = async (n, alvo = page) => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await alvo.screenshot({ path: path.join(FOTOS, n + '.png') }); } };
const passo = async (n, fn) => { await fn(); console.log('ok   ' + n); };
let falhou = 0;
try {
  await page.goto(`http://127.0.0.1:${PORT}/#/assunto?a=d9a10`);
  await C.waitFor();
  await passo('recusa pasta, outro site e link sem vídeo', async () => {
    await bot('Adicionar vídeo').click();
    for (const [l, msg] of [['https://drive.google.com/drive/folders/' + ID, /pasta/], ['https://exemplo.com/file/d/' + ID + '/view', /Google Drive/], ['https://drive.google.com.exemplo.com/file/d/' + ID, /Google Drive/], ['javascript:alert(1)', /Google Drive/], ['https://drive.google.com/file/d/x/view', /Não achei/]]) {
      await link.fill(l); await bot('Salvar').click();
      assert.match(await C.getByRole('alert').innerText(), msg);
    }
    assert.equal(disco().length, 0);
  });
  await passo('guarda só o endereço do vídeo', async () => {
    await link.fill(`https://drive.google.com/file/d/${ID}/view?usp=drive_link`);
    await nome.fill('Aula 1: controle difuso'); await bot('Salvar').click();
    await C.locator('.vd-ver').waitFor();
    const [v] = disco();
    assert.deepEqual([v.aid, v.nome, v.fid], ['d9a10', 'Aula 1: controle difuso', ID]);
    assert.equal(pedidos.length, 0, 'nada vai ao Drive antes de abrir o vídeo');
  });
  await passo('aceita os outros formatos de link, dá nome sozinho e não repete vídeo', async () => {
    await bot('Adicionar vídeo').click();
    await link.fill(`drive.google.com/file/u/1/d/${ID}/view`); await bot('Salvar').click();
    assert.match(await C.getByRole('alert').innerText(), /já está/);
    await link.fill(`https://drive.google.com/open?id=${ID2}&resourcekey=0-abc`); await bot('Salvar').click();
    await C.locator('.vd-ver').nth(1).waitFor();
    const v = disco().find(x => x.fid === ID2);
    assert.deepEqual([v.nome, v.rk], ['Aula 2', '0-abc']);
  });
  await passo('o vídeo abre em tela cheia, com a saída para o Drive', async () => {
    await page.reload();
    await C.locator('.vd-ver').first().click();
    await D.frameLocator('iframe').getByText('Player do Drive').waitFor();
    assert.equal(await D.locator('iframe').getAttribute('src'), `https://drive.google.com/file/d/${ID}/preview`);
    assert.equal(await D.getByRole('link').getAttribute('href'), `https://drive.google.com/file/d/${ID}/view`);
    for (const [w, a] of [[1280, 900], [820, 1180], [390, 844], [360, 740]]) {
      await page.setViewportSize({ width: w, height: a });
      const b = await D.boundingBox(), i = await D.locator('iframe').boundingBox();
      assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, w, a]);
      assert.ok(i.height > a * 0.7 && (await D.evaluate(e => e.scrollWidth <= e.clientWidth)), w + 'px');
      if (w === 820) await foto('player-tablet');
    }
    await D.getByRole('button', { name: 'Fechar' }).click();
    assert.equal(await D.count(), 0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await C.locator('.vd-ver').first().click(); await D.waitFor();
    await page.keyboard.press('Escape'); await D.waitFor({ state: 'detached' });
    await C.locator('.vd-ver').first().click(); await D.waitFor();
    await D.getByRole('button', { name: 'Fechar' }).click();
  });
  await passo('o cartão cabe em 1280, 390 e 360 px', async () => {
    await bot('Adicionar vídeo').click();
    for (const w of [1280, 390, 360]) {
      await page.setViewportSize({ width: w, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + 'px');
      if (w !== 360) await foto('cartao-' + w, w === 390 ? C : page);
    }
    await bot('Cancelar').click();
  });
  await passo('editar o nome e tirar do assunto', async () => {
    await bot('Editar Aula 2').click(); await nome.fill('Revisão'); await bot('Salvar').click();
    await bot('Editar Revisão').waitFor();
    const v = disco().find(x => x.fid === ID2);
    assert.deepEqual([v.nome, v.rk], ['Revisão', '0-abc']);
    await bot('Editar Revisão').click(); await bot('Tirar do assunto').click();
    await bot('Editar Revisão').waitFor({ state: 'detached' });
    assert.deepEqual(disco().map(x => x.fid), [ID]);
  });
  assert.deepEqual(erros, []);
} catch (e) { falhou = 1; console.error('FALHOU', e); }
await browser.close();
srv.removeAllListeners('exit'); srv.kill();
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(falhou);
