/*
 * Motor da sincronização dos dados entre aparelhos, com um repositório privado do GitHub no meio.
 *
 * O mesmo arquivo roda em três lugares:
 *   - no computador (dev/server.mjs e scripts/sincronizar-dados.mjs), sobre a pasta dados/;
 *   - no celular (pages/sinc-aparelho.js, dentro do service worker e de dados.html), sobre o IndexedDB;
 *   - nos testes (testes/sinc.mjs).
 * Por isso não usa import/export nem nada próprio do Node: só crypto.subtle, TextEncoder e btoa/atob.
 *
 * O repositório guarda os mesmos arquivos da pasta dados/:
 *   db/<coleção>/<id>.json   um documento do banco (JSON.stringify(dados, null, 2))
 *   assets/<id>.<ext>        uma imagem
 *
 * Cada aparelho lembra, para cada arquivo, a versão (sha do git) que tinha na última sincronização ("base").
 * A cada rodada compara três coisas: o que há no aparelho, o que há no repositório e a base.
 *   - só o repositório mudou   -> recebe
 *   - só o aparelho mudou      -> envia
 *   - os dois mudaram          -> junta (veja juntar e juntarPagina) e envia o resultado
 *
 * sincronizar({ local, remoto, modo, quem })
 *   local:  { estado(), salvarEstado(e), listar(), ler(caminho), gravar(caminho, bytes), apagar(caminho), sujos(), limpar(caminho, marca) }
 *   remoto: { estado(commitConhecido), ler(shas), gravar({ esperado, mudancas, mensagem }), limite }
 *   modo:   só na primeira vez, quando os dois lados têm dados diferentes: "enviar" (vale o aparelho) ou "receber" (vale o repositório)
 */
(function (global) {
  "use strict";
  const enc = new TextEncoder();
  const dec = new TextDecoder("utf-8", { ignoreBOM: true });

  // sha de um arquivo do jeito que o git calcula: sha1("blob <tamanho>\0" + conteúdo)
  async function sha(bytes) {
    const cab = enc.encode("blob " + bytes.length + "\0");
    const tudo = new Uint8Array(cab.length + bytes.length);
    tudo.set(cab); tudo.set(bytes, cab.length);
    const d = new Uint8Array(await crypto.subtle.digest("SHA-1", tudo));
    let s = "";
    for (const b of d) s += b.toString(16).padStart(2, "0");
    return s;
  }
  function paraBase64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function deBase64(t) {
    const s = atob(String(t).replace(/\s+/g, "")), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  const textoDe = v => JSON.stringify(v, null, 2);
  const bytesDe = v => enc.encode(textoDe(v));
  const ehJson = p => p.startsWith("db/") && p.endsWith(".json");
  const igual = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const ehObjeto = v => !!v && typeof v === "object" && !Array.isArray(v);
  // Lista em que todo item é um objeto com "id" próprio (páginas, ramos e afirmações dos mapas, capítulos da teoria…)
  function listaComId(v) {
    if (!Array.isArray(v) || !v.length) return false;
    const vistos = new Set();
    for (const x of v) {
      if (!ehObjeto(x) || (typeof x.id !== "string" && typeof x.id !== "number") || vistos.has(x.id)) return false;
      vistos.add(x.id);
    }
    return true;
  }

  /*
   * Junta duas versões de um documento que mudou nos dois lados.
   * base é a versão que os dois tinham antes (pode faltar). Campo a campo:
   * quem mudou em relação à base vence; se os dois mudaram o mesmo campo, vale o deste aparelho ("meu").
   * opcoes.maior: em números, vale o maior (tempo ouvido por dia).
   */
  function juntar(base, meu, deles, opcoes) {
    if (igual(meu, deles)) return meu;
    if (base !== undefined && igual(base, meu)) return deles;
    if (base !== undefined && igual(base, deles)) return meu;
    if (ehObjeto(meu) && ehObjeto(deles)) {
      const b = ehObjeto(base) ? base : {}, out = {};
      for (const k of new Set([...Object.keys(meu), ...Object.keys(deles)])) {
        const noMeu = Object.hasOwn(meu, k), noDeles = Object.hasOwn(deles, k), naBase = Object.hasOwn(b, k);
        if (noMeu && noDeles) out[k] = juntar(naBase ? b[k] : undefined, meu[k], deles[k], opcoes);
        else if (noMeu) { if (!(naBase && igual(b[k], meu[k]))) out[k] = meu[k]; }      // some se o outro lado apagou e aqui não mudou
        else if (!(naBase && igual(b[k], deles[k]))) out[k] = deles[k];
      }
      return out;
    }
    if (listaComId(meu) && listaComId(deles)) {
      const porId = l => new Map((listaComId(l) ? l : []).map(x => [x.id, x]));
      const B = porId(base), M = porId(meu), D = porId(deles), out = [];
      for (const x of meu) {
        if (D.has(x.id)) out.push(juntar(B.get(x.id), x, D.get(x.id), opcoes));
        else if (!(B.has(x.id) && igual(B.get(x.id), x))) out.push(x);
      }
      for (const x of deles) if (!M.has(x.id) && !(B.has(x.id) && igual(B.get(x.id), x))) out.push(x);
      return out;
    }
    if (opcoes && opcoes.maior && typeof meu === "number" && typeof deles === "number") return Math.max(meu, deles);
    return meu;
  }

  /*
   * Junta duas versões de uma página do acervo (coleção "pages"). Cada registro tem "rev" (o momento da gravação):
   * o registro inteiro de quem mudou vence; se os dois mudaram o mesmo registro, vale o de rev mais alto.
   * O núcleo do app (classe sh) lê as páginas do mesmo jeito: registro repetido, vale o rev mais alto.
   */
  function juntarPagina(base, meu, deles) {
    const B = (base && base.records) || {}, M = (meu && meu.records) || {}, D = (deles && deles.records) || {}, out = {};
    for (const k of new Set([...Object.keys(M), ...Object.keys(D)])) {
      const m = M[k], d = D[k], b = B[k];
      if (m && d) out[k] = igual(m, d) ? m : b && igual(b, m) ? d : b && igual(b, d) ? m : (d.rev || 0) > (m.rev || 0) ? d : m;
      else if (m) { if (!(b && igual(b, m))) out[k] = m; }
      else if (!(b && igual(b, d))) out[k] = d;
    }
    if (!Object.keys(out).length) return null;
    const molde = meu || deles;
    return { ...molde, records: out, updatedAt: new Date().toISOString(), writeId: "sinc-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10) };
  }

  async function baixar(remoto, shas) {
    const out = new Map();
    let falta = [...new Set(shas.filter(Boolean))];
    while (falta.length) {
      const r = await remoto.ler(falta);
      const antes = out.size;
      for (const [s, b64] of Object.entries(r.blobs || {})) out.set(s, deBase64(b64));
      if (out.size === antes) throw { code: "upstream_error", message: "O GitHub não devolveu os arquivos pedidos." };
      falta = falta.filter(s => !out.has(s));
    }
    return out;
  }

  async function rodada(o) {
    const { local, remoto } = o;
    const limite = remoto.limite || 2500000;
    const est = await local.estado();
    const R = await remoto.estado(est && est.commit ? est.commit : null);
    const marcas = new Map((await local.sujos()).map(s => [s.caminho, s.marca]));
    // Primeira vez neste aparelho (ou primeira vez interrompida no meio: "inicial" guarda a escolha feita).
    const primeira = !est || !!est.inicial;
    if (!primeira && R.igual && !marcas.size) return { enviados: 0, recebidos: [], juntados: 0, grandes: [], commit: est.commit };

    const base = est ? { ...est.base } : {};
    const arvore = R.igual ? { ...base } : { ...R.arvore };
    let candidatos, temLocal = true;
    if (!primeira) {
      candidatos = new Set(marcas.keys());
      if (!R.igual) for (const p of new Set([...Object.keys(arvore), ...Object.keys(base)])) if ((arvore[p] || null) !== (base[p] || null)) candidatos.add(p);
    } else {
      const locais = await local.listar();
      temLocal = locais.length > 0;
      candidatos = new Set([...locais, ...Object.keys(arvore)]);
    }
    const temRemoto = Object.keys(arvore).length > 0;
    const inicial = !primeira ? null : (est && est.inicial) || (!temRemoto ? "enviar" : !temLocal ? "receber" : o.modo) || null;

    const receber = [], enviar = [], conflitos = [], iguais = [];
    let diferentes = 0;
    for (const p of candidatos) {
      const bytes = await local.ler(p);
      const L = bytes ? await sha(bytes) : null, Rm = arvore[p] || null, B = base[p] || null;
      if (L === Rm) { if (L) base[p] = L; else delete base[p]; iguais.push(p); continue; }
      if (primeira) {
        const m = inicial;
        if (m === "enviar") enviar.push({ p, bytes }); else if (m === "receber") receber.push({ p, L }); else diferentes++;
      } else if (L === B) receber.push({ p, L });
      else if (Rm === B) enviar.push({ p, bytes });
      else conflitos.push({ p, bytes, L });
    }
    if (diferentes) throw { code: "escolher", diferentes, message: "Este aparelho e a nuvem têm dados diferentes. Escolha qual cópia vale." };

    if (primeira && (enviar.length || receber.length)) await local.salvarEstado({ commit: null, base, inicial });
    const recebidos = [];
    let juntados = 0;

    // 1. O que mudou nos dois lados: junta, grava aqui e põe na fila de envio.
    if (conflitos.length) {
      const blobs = await baixar(remoto, conflitos.map(c => arvore[c.p]));
      // A versão anterior ajuda a juntar, mas não é obrigatória: sem ela, nada é apagado ao juntar.
      try { for (const [s, v] of await baixar(remoto, conflitos.map(c => base[c.p]).filter(s => s && !blobs.has(s)))) blobs.set(s, v); } catch {}
      const ler = b => { if (!b) return undefined; try { return JSON.parse(dec.decode(b)); } catch { return undefined; } };
      for (const c of conflitos) {
        const Rm = arvore[c.p] || null, bytesDeles = Rm ? blobs.get(Rm) : null;
        let resultado;
        if (ehJson(c.p)) {
          const meu = ler(c.bytes), deles = ler(bytesDeles), b = ler(base[c.p] ? blobs.get(base[c.p]) : null);
          let r;
          if (c.p.startsWith("db/pages/")) r = juntarPagina(b, meu, deles);
          else if (meu === undefined) r = deles;            // apagado aqui, mudado lá: fica o de lá
          else if (deles === undefined) r = meu;            // apagado lá, mudado aqui: fica o daqui
          else r = juntar(b, meu, deles, { maior: c.p.startsWith("db/ouvir/") });
          resultado = r === undefined || r === null ? null : bytesDe(r);
        } else resultado = c.bytes || bytesDeles || null;
        const S = resultado ? await sha(resultado) : null;
        if (S !== c.L) { if (resultado) await local.gravar(c.p, resultado); else await local.apagar(c.p); recebidos.push(c.p); }
        if (S === Rm) { if (S) base[c.p] = S; else delete base[c.p]; iguais.push(c.p); }
        else enviar.push({ p: c.p, bytes: resultado });
        juntados++;
      }
    }

    // 2. O que só mudou no repositório: grava aqui.
    if (receber.length) {
      const blobs = await baixar(remoto, receber.map(x => arvore[x.p]));
      for (const { p, L } of receber) {
        const b = await local.ler(p); if ((b ? await sha(b) : null) !== L) continue; // mudou neste aparelho durante a sincronização: fica para a próxima rodada
        const s = arvore[p];
        if (s) { await local.gravar(p, blobs.get(s)); base[p] = s; } else { await local.apagar(p); delete base[p]; }
        recebidos.push(p);
      }
    }
    for (const p of iguais) if (marcas.has(p)) await local.limpar(p, marcas.get(p));

    // 3. O que só mudou aqui: envia em lotes (cada lote vira um commit).
    let commit = R.commit, emLinha = true, enviados = 0;
    const grandes = [];
    let lote = [], tamanho = 0;
    const despachar = async () => {
      if (!lote.length) return;
      const esperado = {};
      for (const m of lote) esperado[m.caminho] = arvore[m.caminho] || null;
      const n = lote.length;
      const r = await remoto.gravar({ esperado, mudancas: lote, mensagem: `Audis (${o.quem || "aparelho"}): ${n} ${n === 1 ? "alteração" : "alterações"}` });
      if (r.pai !== commit) emLinha = false; // outro aparelho gravou no meio: a próxima rodada confere a árvore inteira
      commit = r.commit;
      for (const m of lote) {
        const s = (r.shas && r.shas[m.caminho]) || null;
        if (s) { base[m.caminho] = s; arvore[m.caminho] = s; } else { delete base[m.caminho]; delete arvore[m.caminho]; }
        if (marcas.has(m.caminho)) await local.limpar(m.caminho, marcas.get(m.caminho));
        enviados++;
      }
      lote = []; tamanho = 0;
      await local.salvarEstado(primeira ? { commit: null, base, inicial } : { commit: null, base });
    };
    // A página "settings" do acervo vai por último: sem ela o app não abre o acervo ("Acervo incompleto"),
    // então um aparelho que receba um envio ainda pela metade não trabalha em cima de dados parciais.
    const porUltimo = p => (p.startsWith("db/pages/settings.") ? 1 : 0);
    enviar.sort((x, y) => porUltimo(x.p) - porUltimo(y.p));
    for (const e of enviar) {
      const m = !e.bytes ? { caminho: e.p, apagar: true } : ehJson(e.p) ? { caminho: e.p, texto: dec.decode(e.bytes) } : { caminho: e.p, base64: paraBase64(e.bytes) };
      const t = !e.bytes ? 60 : ehJson(e.p) ? e.bytes.length + 80 : Math.ceil(e.bytes.length * 1.34) + 80;
      if (t > limite) { grandes.push(e.p); continue; }
      if (tamanho + t > limite) await despachar();
      lote.push(m); tamanho += t;
    }
    await despachar();

    await local.salvarEstado({ commit: emLinha ? commit : null, base });
    return { enviados, recebidos, juntados, grandes, commit };
  }

  async function sincronizar(o) {
    for (let t = 0; t < 4; t++) {
      try { return await rodada(o); }
      catch (e) { if (!e || e.code !== "conflito") throw e; } // o repositório mudou entre a leitura e a gravação: recomeça
    }
    throw { code: "ocupado", message: "Outro aparelho está gravando ao mesmo tempo. Tente de novo em instantes." };
  }

  const Motor = { sincronizar, sha, paraBase64, deBase64, juntar, juntarPagina, textoDe, bytesDe, ehJson };
  if (typeof module !== "undefined" && module.exports) module.exports = Motor;
  else global.AudisMotor = Motor;
})(typeof self !== "undefined" ? self : globalThis);
