// Lado "computador" da sincronização: a pasta dados/ vista pelo motor (sinc/motor.cjs).
// Os arquivos de dados/db e dados/assets já têm o mesmo nome e o mesmo conteúdo que vão para o repositório.
// O que este computador tinha na última sincronização fica em dados/.sinc.json.
import fs from 'node:fs';
import path from 'node:path';
import motor from './motor.cjs';
import { sincroniza } from './github.mjs';

export function pastaLocal(dados) {
  const arqEstado = path.join(dados, '.sinc.json');
  const visto = new Map(); // caminho -> { mtimeMs, size, sha }: evita recalcular o sha de arquivo que não mudou
  const abs = p => path.join(dados, ...p.split('/'));

  function listar() {
    const out = [];
    const andar = (dir, rel) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const r = rel + '/' + e.name;
        if (e.isDirectory()) andar(path.join(dir, e.name), r);
        else if (sincroniza(r)) out.push(r);
      }
    };
    andar(path.join(dados, 'db'), 'db');
    andar(path.join(dados, 'assets'), 'assets');
    return out;
  }
  async function shaDe(p) {
    let st;
    try { st = fs.statSync(abs(p)); } catch { visto.delete(p); return null; }
    const v = visto.get(p);
    if (v && v.mtimeMs === st.mtimeMs && v.size === st.size) return v.sha;
    const s = await motor.sha(new Uint8Array(fs.readFileSync(abs(p))));
    visto.set(p, { mtimeMs: st.mtimeMs, size: st.size, sha: s });
    return s;
  }
  function estado() {
    try { const e = JSON.parse(fs.readFileSync(arqEstado, 'utf8')); return e && typeof e.base === 'object' ? e : null; } catch { return null; }
  }
  return {
    listar: async () => listar(),
    estado: async () => estado(),
    async salvarEstado(e) { fs.mkdirSync(dados, { recursive: true }); fs.writeFileSync(arqEstado + '.tmp', JSON.stringify(e)); fs.renameSync(arqEstado + '.tmp', arqEstado); },
    async ler(p) { try { return new Uint8Array(fs.readFileSync(abs(p))); } catch { return null; } },
    async gravar(p, bytes) { const f = abs(p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', bytes); fs.renameSync(f + '.tmp', f); },
    async apagar(p) { try { fs.unlinkSync(abs(p)); } catch {} },
    // Aqui "sujo" é todo arquivo diferente da última sincronização, inclusive o que foi mexido fora do app.
    async sujos() {
      const e = estado();
      if (!e) return [];
      const out = [], aqui = new Set(listar());
      for (const p of aqui) { const s = await shaDe(p); if (s !== e.base[p]) out.push({ caminho: p, marca: s }); }
      for (const p of Object.keys(e.base)) if (!aqui.has(p)) out.push({ caminho: p, marca: 'apagado' });
      return out;
    },
    async limpar() {},
  };
}

// Uma rodada de sincronização da pasta dados/ com o repositório. Uma de cada vez.
// modo "receber" troca arquivos da pasta pelos do repositório: antes, a pasta inteira é copiada para dados-antes-de-receber-<data>/.
let emCurso = null;
export function sincronizarPasta(dados, { modo, remoto } = {}) {
  if (emCurso) return emCurso;
  emCurso = (async () => {
    const local = pastaLocal(dados);
    let copia = null;
    if (modo === 'receber' && !(await local.estado()) && (await local.listar()).length) {
      copia = path.join(path.dirname(dados), 'dados-antes-de-receber-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
      fs.cpSync(dados, copia, { recursive: true });
    }
    const { remotoDireto } = await import('./github.mjs');
    const r = await motor.sincronizar({ local, remoto: remoto || remotoDireto(), modo, quem: 'computador' });
    return { ...r, copia };
  })().finally(() => { emCurso = null; });
  return emCurso;
}
