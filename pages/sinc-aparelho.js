/*
 * Sincronização no celular (endereço do Vercel): liga o motor (sinc-motor.js, cópia de sinc/motor.cjs)
 * ao que está guardado no navegador (armazem.js) e à função api/sinc, que fala com o GitHub.
 * É carregado pelo service worker (sw.js) e por dados.html. Precisa de armazem.js e sinc-motor.js antes.
 *
 * Só funciona onde o endereço tem api/sinc configurada (Vercel) e este aparelho tem a senha guardada.
 */
(function (global) {
  "use strict";
  const A = global.AudisArmazem, M = global.AudisMotor;
  const base = global.registration ? global.registration.scope : new URL("./", global.location.href).href;
  const API = caminho => new URL("api/" + caminho, base).href;
  const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg", "application/pdf": "pdf", "video/mp4": "mp4", "video/webm": "webm", "text/plain": "txt", "text/csv": "csv", "text/markdown": "md", "application/json": "json" };
  const TIPO = Object.fromEntries(Object.entries(EXT).map(([t, e]) => [e, t]));

  // "coleção/id" do banco <-> caminho no repositório (o mesmo nome de arquivo da pasta dados/ do computador)
  const caminhoDoc = chave => "db/" + chave.split("/").map(encodeURIComponent).join("/") + ".json";
  const chaveDoc = caminho => caminho.slice(3, -5).split("/").map(decodeURIComponent).join("/");
  const caminhoAsset = (id, tipo) => "assets/" + id + "." + (EXT[tipo] || "bin");
  // O diário e a trava de gravação do acervo valem só dentro de um aparelho.
  const sincroniza = chave => !/^(journal|meta)\//.test(chave);

  const local = {
    estado: () => A.sinc.ler("estado").then(e => e || null),
    salvarEstado: e => A.sinc.gravar("estado", e),
    async listar() {
      const docs = (await A.chavesDocs()).map(String).filter(sincroniza).map(caminhoDoc);
      const imgs = (await A.listarAssets()).map(a => caminhoAsset(a.id, a.tipo));
      return [...docs, ...imgs];
    },
    async ler(p) {
      if (p.startsWith("db/")) { const d = await A.lerDoc(chaveDoc(p)); return d === undefined ? null : M.bytesDe(d); }
      const a = await A.lerAsset(p.slice(7).split(".")[0]);
      return a ? new Uint8Array(a.dados) : null;
    },
    async gravar(p, bytes) {
      if (p.startsWith("db/")) return A.gravar(chaveDoc(p), JSON.parse(new TextDecoder().decode(bytes)));
      const [id, ext] = p.slice(7).split(".");
      return A.gravarAsset(id, TIPO[ext] || "application/octet-stream", bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    },
    apagar: p => (p.startsWith("db/") ? A.apagar(chaveDoc(p)) : A.apagarAsset(p.slice(7).split(".")[0])),
    sujos: () => A.sinc.sujos(),
    limpar: (p, marca) => A.sinc.limpar(p, marca),
  };

  async function pedir(corpo) {
    const senha = await A.lerAjuste("senha-ia");
    if (!senha) throw { code: "unavailable", message: "Falta a senha neste aparelho (em Dados neste aparelho)." };
    let r;
    try { r = await fetch(API("sinc"), { method: "POST", headers: { "content-type": "application/json", "x-audis-senha": senha }, body: JSON.stringify(corpo) }); }
    catch { throw { code: "offline", message: "Sem internet. As mudanças ficam guardadas neste aparelho e sobem depois." }; }
    if (r.status === 413) throw { code: "invalid_request", message: "Um envio ficou grande demais." };
    const out = await r.json().catch(() => null);
    if (!r.ok || !out) throw { code: (out && out.code) || "upstream_error", message: (out && out.message) || "A sincronização não respondeu (" + r.status + ").", caminhos: out && out.caminhos };
    return out;
  }
  const remoto = {
    limite: 1800000, // o Vercel recusa pedidos acima de 4,5 MB, e o texto cresce ao ser embrulhado no pedido
    estado: commit => pedir({ acao: "estado", commit }),
    ler: shas => pedir({ acao: "ler", shas }),
    gravar: g => pedir({ acao: "gravar", ...g }),
  };

  // O endereço tem sincronização? Pergunta ao servidor no máximo a cada 10 minutos; sem internet, vale a última resposta.
  let visto = { quando: 0, tem: null };
  async function disponivel() {
    if (!(await A.lerAjuste("senha-ia").catch(() => null))) return false;
    if (visto.tem !== null && Date.now() - visto.quando < 600000) return visto.tem;
    try {
      const r = await fetch(API("config"), { cache: "no-store" });
      const c = r.ok && (r.headers.get("content-type") || "").includes("json") ? await r.json() : {};
      visto = { quando: Date.now(), tem: c.sinc === true };
      await A.sinc.gravar("tem", visto.tem);
    } catch { visto = { quando: Date.now() - 540000, tem: (await A.sinc.ler("tem").catch(() => false)) === true }; }
    return visto.tem;
  }

  let ultimaEscrita = 0, rodando = false;
  const Sinc = {
    caminhoDoc, caminhoAsset, sincroniza,
    // Chamado pelo service worker a cada gravação do app.
    async sujar(caminho) { ultimaEscrita = Date.now(); try { await A.sinc.sujar(caminho); } catch {} },
    esquecerEndereco() { visto = { quando: 0, tem: null }; },
    async estado() {
      if (!(await disponivel())) return { disponivel: false };
      const info = (await A.sinc.ler("info")) || {};
      const ligada = !!(await local.estado());
      return { disponivel: true, ligada, onde: "aparelho", pendentes: ligada ? await A.sinc.contarSujos() : 0, ultima: info.ultima || null, erro: info.erro || null, escolher: !!info.escolher, rodando, ultimaEscrita };
    },
    // Uma rodada. modo: "enviar" ou "receber", só quando é preciso escolher qual cópia vale.
    async agora(modo) {
      if (!(await disponivel())) return { disponivel: false };
      const rodar = async () => {
        rodando = true;
        const info = (await A.sinc.ler("info")) || {};
        try {
          const quem = /Mobi|Android|iPhone|iPad/i.test((global.navigator && global.navigator.userAgent) || "") ? "celular" : "navegador";
          const r = await M.sincronizar({ local, remoto, modo, quem });
          await A.sinc.gravar("info", { ultima: new Date().toISOString(), erro: null, escolher: false });
          return { ok: true, enviados: r.enviados, recebidos: r.recebidos.map(p => (p.startsWith("db/") ? chaveDoc(p) : p)), juntados: r.juntados, grandes: r.grandes };
        } catch (e) {
          const escolher = !!e && e.code === "escolher";
          const erro = escolher ? null : String((e && e.message) || e);
          await A.sinc.gravar("info", { ultima: info.ultima || null, erro, escolher }).catch(() => {});
          return { ok: false, escolher, erro, offline: !!e && e.code === "offline" };
        } finally { rodando = false; }
      };
      // Uma rodada de cada vez, mesmo com o app e a página de dados abertos juntos.
      const travas = global.navigator && global.navigator.locks;
      return travas ? travas.request("audis-sinc", rodar) : rodar();
    },
  };
  global.AudisSinc = Sinc;
})(typeof self !== "undefined" ? self : window);
