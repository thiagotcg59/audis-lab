// Teste do Cronograma (módulo 47): dias que passaram e o que acumula em hoje, com relógio simulado e banco temporário.
//   npm run test:cronograma     (precisa de npm install e do Chromium do Playwright)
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audis-cronograma-'));
const PORT = String(6500 + Math.floor(Math.random() * 300));
const srv = spawn(process.execPath, [path.join(raiz, 'dev/server.mjs')], { env: { ...process.env, PORT, AUDIS_DADOS: tmp, ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', AUDIS_IA: '' }, stdio: 'pipe' });
await new Promise((ok, no) => { srv.stdout.on('data', d => String(d).includes('http://') && ok()); srv.on('exit', c => no(new Error('servidor saiu: ' + c))); });

const arq = path.join(tmp, 'db/crono/plano.json');
const plano = () => JSON.parse(fs.readFileSync(arq));
const browser = await chromium.launch();
const erros = [];
const pausa = ms => new Promise(r => setTimeout(r, ms));
// abre o cronograma num dia, num navegador limpo (como se fosse outro aparelho)
let ctx, page;
const abre = async (quando, largura = 390) => {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: largura, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
  page = await ctx.newPage();
  page.on('pageerror', e => erros.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date(quando + 'T15:00:00') });
  await page.goto(`http://127.0.0.1:${PORT}/#/cronograma`);
  await passa(6);
  for (let i = 0; i < 20 && !(fs.existsSync(arq) && plano().ate === quando && plano().dia?.d === quando); i++) await passa(1);
};
const passa = async s => { await page.clock.runFor(s * 1000); await pausa(250); };
const dia = r => page.locator('.cr-sem > .cr-dia:has(.cr-dia-r)').filter({ has: page.locator('summary b', { hasText: r }) });
const pend = () => page.locator('.cr-pend .cr-i');
const est = () => { try { return JSON.parse(fs.readFileSync(path.join(tmp, 'db/ciclo/andamento.json'))).est || {}; } catch { return {}; } };
const foto = async (nome, l = page) => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await l.screenshot({ path: path.join(FOTOS, nome + '.png') }); } };
const ids = d => d.it.map(i => i.a);
let n = 0, falhou = 0;
const passo = async (nome, fn) => { await fn(); n++; console.log('ok   ' + nome); };
try {
  let seg, ter;
  await passo('quem já usava sem dias guardados: segunda e terça são recalculadas e nada se repete em hoje', async () => {
    await abre('2026-12-28'); await pausa(300);
    seg = plano().dia;
    // o formato de antes: só o plano de hoje, que repetia o que não foi feito na véspera
    fs.writeFileSync(arq, JSON.stringify({ cfg: plano().cfg, pri: {}, prog: {}, dia: { d: '2026-12-30', it: seg.it }, disc: [], rev: [] }));
    await abre('2026-12-30');
    const p = plano();
    assert.deepEqual(p.ant.map(x => x.d), ['2026-12-28', '2026-12-29']);
    assert.deepEqual(ids(p.ant[0]), ids(seg));
    const soma = {};
    for (const i of [...p.ant.flatMap(x => x.it), ...p.dia.it]) soma[i.a] = (soma[i.a] || 0) + i.f;
    for (const [a, f] of Object.entries(soma)) assert.ok(f <= 1.001, `${a} aparece ${f} vezes`);
    assert.ok(p.dia.it.length, 'hoje também tem a matéria do dia');
    ter = p.ant[1];
    assert.equal(await pend().count(), p.ant.flatMap(x => x.it).length);
    await foto('hoje-com-acumulado-390', page.locator('.cr-hoje'));
  });

  await passo('marca a matéria de ontem abrindo o dia na semana', async () => {
    const d = dia('Ontem, terça 29/12');
    await d.locator('summary').click();
    assert.equal(await d.locator('input').count(), ter.it.length);
    await d.locator('input').first().click(); await passa(1);
    assert.ok(await d.locator('input').first().isChecked());
    const p = plano(), i = p.ant[1].it[0];
    assert.equal(i.ok, true);
    assert.ok(Math.abs(p.prog[i.a] - i.f) < 0.001);
    assert.match(await d.locator('summary').innerText(), new RegExp(`1 de ${ter.it.length} feitos`));
    assert.equal(!!est()[i.a], i.f >= 0.995, 'só fecha no Edital quando o assunto acabou');
    await foto('semana-com-ontem-390', page.locator('.cr-sem').first());
  });

  await passo('marca e desmarca o de segunda no cartão de hoje', async () => {
    const c = pend().first().locator('input');
    await c.click(); await passa(1);
    assert.ok(await c.isChecked(), 'o marcado hoje continua à vista');
    assert.equal(plano().ant[0].it[0].ok, true);
    await c.click(); await passa(1);
    assert.equal(plano().ant[0].it[0].ok, false);
    assert.equal(plano().prog[plano().ant[0].it[0].a], undefined);
  });

  await passo('no dia seguinte acumula o que não foi marcado em hoje, e o feito sai da lista', async () => {
    const antes = plano(), falta = [...antes.ant, antes.dia].flatMap(x => x.it.filter(i => !i.ok));
    // 31/12 e 01/01 são folgas padrão
    await abre('2027-01-02');
    const p = plano();
    assert.deepEqual(p.ant.map(x => x.d), ['2026-12-28', '2026-12-29', '2026-12-30']);
    assert.deepEqual(p.ant[2].it, antes.dia.it);
    assert.equal(await pend().count(), falta.length);
    assert.equal(p.dia.d, '2027-01-02');
  });

  await passo('dia em que o app não foi aberto também acumula', async () => {
    await abre('2027-01-05');
    assert.deepEqual(plano().ant.map(x => x.d).slice(3), ['2027-01-02', '2027-01-03', '2027-01-04']);
  });

  await passo('todos os pedaços marcados fecham o assunto no Edital', async () => {
    const a = plano().ant[0].it[0].a;
    for (const x of plano().ant) for (const [k, i] of x.it.entries()) {
      if (i.a !== a) continue;
      const [y, m, d] = x.d.split('-'), l = dia(`${d}/${m}`);
      await l.evaluate(e => { e.open = true; e.closest('.cr-sem').open = true; });
      if (!i.ok) { await l.locator('.cr-i').filter({ has: page.locator(`a[href*="${a}"]`) }).locator('input').click(); await passa(1); }
    }
    const total = plano().ant.flatMap(x => x.it).filter(i => i.a === a).reduce((s, i) => s + i.f, 0);
    assert.equal(!!est()[a], total >= 0.995);
    assert.ok(Math.abs(plano().prog[a] - total) < 0.01);
  });

  await passo('Já estudado mostra o concluído por dia, o marcado no Edital e a última revisão', async () => {
    const hist = () => page.locator('.cr-sec').filter({ has: page.locator('h2', { hasText: 'Já estudado' }) });
    const feitos = new Set([...Object.keys(est()), ...plano().ant.flatMap(x => x.it.filter(i => i.ok).map(i => i.a))]);
    assert.ok(feitos.size >= 2);
    assert.equal(await hist().locator('li').count(), feitos.size);
    // concluído no Edital num dia que passou, fora do plano, com revisão marcada no mapa
    const A = 'd9a40';
    await page.evaluate(async a => {
      const db = await window.claude.use('db'), r = db.doc('ciclo/andamento'), d = (await r.get()).data() || {};
      await r.set({ ...d, est: { ...d.est, [a]: '2026-12-29' } });
      await db.doc('mapas/m1').set({ nome: 'Mapa', disc: 'X', ci: a, pags: [{ id: 'p1', est: '2026-12-29', rev: ['2027-01-03'] }] });
    }, A);
    await abre('2027-01-05');
    const li = hist().locator('li').filter({ has: page.locator(`a[href*="${A}"]`) });
    assert.match(await li.innerText(), /revisado em 03\/01/);
    const d = page.locator('.cr-dia.ido').filter({ has: page.locator('summary b', { hasText: 'terça 29/12' }) });
    assert.match(await d.locator('summary').textContent(), /mais 1 fora do plano/);
    assert.equal(await d.locator('.cr-fora li').count(), 1);
    await foto('ja-estudado-390', hist());
  });

  await passo('nada estoura a largura', async () => {
    for (const l of [1280, 390, 360]) {
      await page.setViewportSize({ width: l, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'estourou: ' + l);
    }
  });

  await passo('dividir pelos próximos dias esvazia o acumulado, mas o dia que passou continua marcável', async () => {
    await page.getByRole('button', { name: 'Dividir pelos próximos dias' }).click(); await passa(1);
    assert.equal(await pend().locator('input:not(:checked)').count(), 0);
    await abre('2027-01-05');
    assert.equal(await page.getByRole('button', { name: 'Dividir pelos próximos dias' }).count(), 0);
    const d = dia('segunda 04/01');
    await d.evaluate(e => { e.open = true; e.closest('.cr-sem').open = true; });
    await d.locator('input').first().click(); await passa(1);
    assert.ok(await d.locator('input').first().isChecked());
  });
  assert.deepEqual(erros, []);
} catch (e) {
  falhou = 1;
  console.error('FALHOU', e, erros);
  await foto('falha');
} finally {
  await browser.close();
  srv.removeAllListeners('exit');
  srv.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(falhou ? 'falhou' : `${n} passos ok`);
process.exit(falhou);
