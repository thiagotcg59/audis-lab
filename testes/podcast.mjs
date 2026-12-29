// Teste do podcast do mapa (módulo 45) e das duas vozes (módulo 35): Claude e vozes simulados, banco local numa pasta temporária.
//   npm run test:podcast     (precisa de npm install e do Chromium do Playwright)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { sexoGoogle } from '../ia/voz.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const FOTOS = process.env.AUDIS_FOTOS || null; // pasta para guardar imagens das telas (opcional)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audis-podcast-'));
const grava = (doc, x) => { const f = path.join(tmp, 'db', doc + '.json'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x)); };
// 9 ramos com 5 afirmações (45, bem mais do que as 26 falas de antes) e um ramo só com o nome
const ramos = Array.from({ length: 9 }, (_, r) => ({ id: 'r' + r, t: 'Ramo ' + (r + 1), itens: Array.from({ length: 5 }, (_, i) => ({ id: `i${r}-${i}`, x: `Regra {{${r + 1}.${i + 1}}} do ramo.`, m: '' })) }));
ramos.push({ id: 'r9', t: 'Ramo sem afirmação', itens: [] });
const antigo = { sig: 'x', at: '2026-12-01T00:00:00Z', t: 'Episódio antigo', f: Array.from({ length: 26 }, (_, i) => ({ q: i % 2, x: 'Fala antiga número ' + i + '.' })) };
grava('mapas/m1', { nome: 'Licitações', disc: 'Direito Administrativo', up: '2026-12-28T00:00:00Z', srs: {},
  pags: [{ id: 'p1', titulo: 'Licitações', w: 10, h: 10, mst: {}, at: '2026-12-28T00:00:00Z', ramos, pod: antigo }] });
const PORT = String(7400 + Math.floor(Math.random() * 300));
const srv = spawn(process.execPath, [path.join(raiz, 'dev/server.mjs')], { env: { ...process.env, PORT, AUDIS_DADOS: tmp, ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', AUDIS_IA: '' }, stdio: 'pipe' });
await new Promise((ok, no) => { srv.stdout.on('data', d => String(d).includes('http://') && ok()); srv.on('exit', c => no(new Error('servidor saiu: ' + c))); });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
page.setDefaultTimeout(10000);
const erros = [], pedidos = [], vozes = [];
page.on('pageerror', e => erros.push(e.message));
const google = (id, nome, tipo, gratis) => ({ id, nome, chave: 'gg:' + nome + ':', tipo, gratis, sexo: sexoGoogle(nome) });
const KORE = google('gg', 'pt-BR-Chirp3-HD-Kore', 'Chirp 3 HD', 1e6), ALGENIB = google('gg2', 'pt-BR-Chirp3-HD-Algenib', 'Chirp 3 HD', 1e6);
const WAVE_B = google('gg3', 'pt-BR-Wavenet-B', 'WaveNet', 4e6), EL = { id: 'el', nome: 'ElevenLabs', chave: 'x' };
let fontes = [EL, KORE, ALGENIB, WAVE_B], teimosa = false;
await page.route('**/__config', r => r.fulfill({ json: { sample: true, images: false, voz: true, vozes: fontes } }));
// O Claude simulado: na primeira vez que vê um trecho com a afirmação 13, "esquece" dela e da 14
let esqueceu = false;
await page.route('**/__sample', r => {
  const txt = JSON.parse(r.request().postData()).turns[0].text, dados = txt.slice(txt.indexOf('RAMOS DA PÁGINA'));
  const nums = [...dados.matchAll(/^(\d+)\. /gm)].map(m => +m[1]);
  pedidos.push({ txt, nums });
  let falas;
  if (txt.includes('Escreva só o fim')) falas = [{ quem: 'Beto', texto: 'Recapitulando todos os ramos.' }, { quem: 'Ana', texto: 'Isso mesmo, até a próxima.' }];
  else {
    let cobre = nums;
    if (nums.includes(13) && (!esqueceu || teimosa)) { cobre = nums.filter(n => n !== 13 && n !== 14); esqueceu = true; }
    falas = cobre.map((n, i) => ({ quem: i % 2 ? 'Beto' : 'Ana', texto: `Explico a afirmação ${n} do mapa.`, cobre: [n] }));
  }
  return r.fulfill({ json: { text: JSON.stringify({ titulo: 'Licitações do começo ao fim', falas }), calls: [] } });
});
const wav = Buffer.alloc(44 + 1600, 0); // 0,1 s de silêncio
wav.write('RIFF', 0); wav.writeUInt32LE(36 + 1600, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(1600, 40);
await page.route('**/__voz', r => { vozes.push(JSON.parse(r.request().postData())); return r.fulfill({ contentType: 'audio/wav', body: wav }); });
const pag = () => JSON.parse(fs.readFileSync(path.join(tmp, 'db/mapas/m1.json'), 'utf8')).pags[0];
const espera = async (fn, oque) => { for (let i = 0; i < 150; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 100)); } assert.fail('não aconteceu: ' + oque); };
const foto = async nome => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, nome + '.png') }); } };
const abre = async (fonte = 'gg2') => {
  await page.goto('about:blank');
  await page.goto(`http://127.0.0.1:${PORT}/#/mapas?m=m1`);
  await page.evaluate(f => { localStorage.setItem('audis:ov', JSON.stringify({ v: 2, voz: '', fonte: f })); return caches.delete('audis-voz-v1'); }, fonte);
  await page.getByRole('button', { name: /^Podcast/ }).first().click();
};
const passo = async (nome, fn) => { await fn(); console.log('ok   ' + nome); };
let falhou = 0;
try {
  await passo('episódio antigo de uma página grande é avisado e pode ser escrito completo', async () => {
    await abre();
    await page.getByText('pode não cobrir todos os ramos').waitFor();
    for (const width of [1280, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a página estourou a largura em ' + width);
      await page.getByText('pode não cobrir todos os ramos').evaluate(e => e.scrollIntoView({ block: 'center' }));
      await foto('antigo-' + width);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole('button', { name: '✦ Escrever completo' }).click();
    await espera(() => pag().pod.n, 'episódio novo gravado');
  });
  await passo('o episódio explica todas as afirmações, na ordem, e pede de novo as que faltaram', async () => {
    const { pod } = pag(), ditas = pod.f.map(o => +(/afirmação (\d+)/.exec(o.x) || [])[1]).filter(Boolean);
    assert.equal(pod.n, 46);
    assert.equal(pod.fora, undefined);
    assert.deepEqual([...ditas].sort((a, b) => a - b), Array.from({ length: 46 }, (_, i) => i + 1));
    assert.equal(pedidos.length, 7); // 5 partes, 1 repetição das esquecidas, 1 fim
    assert.deepEqual(pedidos.find(p => p.txt.includes('ficaram sem explicação')).nums, [13, 14]);
    assert.equal(pedidos.at(-1).nums.length, 46);
    assert.match(pod.f.at(-1).x, /até a próxima/);
    assert.equal(pod.t, 'Licitações do começo ao fim');
    assert.equal(await page.getByText('pode não cobrir todos os ramos').count(), 0);
    await foto('completo');
  });
  await passo('se o Claude insiste em pular afirmações, o episódio é guardado com o aviso', async () => {
    teimosa = true;
    await page.getByRole('button', { name: 'Escrever este episódio de novo' }).click();
    await page.getByText('2 afirmações da página podem ter ficado sem explicação.').waitFor();
    assert.equal(pag().pod.fora, 2);
  });
  const ANA = /afirmação (1|3)\b/, BETO = /afirmação (2|4)\b/;
  for (const [nome, lista, fonte, ana, beto] of [
    ['voz masculina escolhida: Ana fica com a feminina', [EL, KORE, ALGENIB, WAVE_B], 'gg2', 'gg', 'gg2'],
    ['voz feminina escolhida: Beto fica com a masculina', [EL, KORE, ALGENIB, WAVE_B], 'gg', 'gg', 'gg2'],
    ['voz masculina sem par do mesmo tipo: Ana usa a feminina de outro tipo com cota', [EL, KORE, ALGENIB, WAVE_B], 'gg3', 'gg', 'gg3'],
    ['uma voz só: lê os dois', [WAVE_B], 'gg3', 'gg3', 'gg3'],
  ]) await passo(nome, async () => {
    fontes = lista;
    vozes.length = 0;
    await abre(fonte);
    await page.getByRole('button', { name: '▶ Ouvir o episódio' }).click();
    const de = re => [...new Set(vozes.filter(v => re.test(v.text)).map(v => v.fonte))];
    await espera(() => vozes.filter(v => ANA.test(v.text) || BETO.test(v.text)).length >= 4, 'quatro falas pedidas');
    assert.deepEqual([de(ANA), de(BETO), de(/Licitações/)], [[ana], [beto], [ana]]);
  });
  await passo('a leitura vai até a última fala', async () => {
    await espera(() => vozes.some(v => /até a próxima/.test(v.text)), 'última fala lida');
    await page.getByText('Fim da leitura').waitFor();
  });
  assert.deepEqual(erros, []);
} catch (e) { falhou = 1; console.log('FALHA ' + (e.stack || e)); await foto('falha'); }
finally { await browser.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(falhou ? '\nFalhou.' : '\nTudo certo.');
process.exit(falhou);
