/*
 * Sincronização vista pela página do app (computador e celular usam este mesmo arquivo).
 * Quem faz o trabalho é o servidor local (dev/server.mjs) ou o service worker (pages/sw.js), nas rotas
 * /__sinc (estado) e /__sinc/agora (uma rodada). Aqui ficam só: quando pedir uma rodada,
 * a linha de estado no rodapé e o aviso de que chegaram dados de outro aparelho.
 * Onde a sincronização não está configurada, este arquivo não faz nada.
 */
(function () {
  "use strict";
  // Cópias que os módulos mantêm no localStorage para abrir rápido: saem quando o banco muda por fora.
  const CACHES = ["magis:fc-srs", "magis:fc-q", "magis:rx-types", "magis:rx-pairs", "audis:qd-items", "audis:plano", "audis:mp-items", "audis:te-items", "audis:ci"];
  let rodando = null, ultimaRodada = 0, ultimo = null, barra = null;

  async function estado() {
    try { const r = await fetch("/__sinc", { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; }
  }
  function hora(iso) { try { return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); } catch { return ""; } }

  // Linha de estado: no celular, é o link do rodapé que já leva a "Dados neste aparelho"; no computador, uma linha nova.
  function linha() {
    let el = document.querySelector(".rodape-dados a") || document.querySelector(".rodape-dados span");
    if (!el) {
      const p = document.createElement("p");
      p.className = "rodape-dados";
      p.style.cssText = "text-align:center;padding:14px 16px;font:12px/1.4 -apple-system,BlinkMacSystemFont,sans-serif;color:#7c827d;overflow-wrap:anywhere";
      el = document.createElement("span");
      p.appendChild(el); document.body.appendChild(p);
    }
    return el;
  }
  function pintar(s) {
    if (!s || !s.disponivel) return;
    ultimo = s;
    const el = linha(), n = s.pendentes || 0;
    const mud = n === 1 ? "1 mudança" : n + " mudanças";
    let t, alerta = false;
    if (s.escolher) { alerta = true; t = s.onde === "computador" ? "Sincronização parada: este computador e a nuvem têm dados diferentes. No terminal, rode: npm run dados:sincronizar" : "Sincronização parada: falta escolher qual cópia vale · toque aqui"; }
    else if (s.erro) { alerta = true; t = "Não sincronizou: " + s.erro + (n ? " · " + mud + " guardada(s) aqui" : ""); }
    else if (s.rodando || rodando) t = "Sincronizando…";
    else if (n) t = mud + " para enviar";
    else if (s.ultima) t = "Sincronizado às " + hora(s.ultima) + (s.onde === "computador" ? "" : " · Dados neste aparelho");
    else t = "Sincronização ligada" + (s.onde === "computador" ? "" : " · Dados neste aparelho");
    el.textContent = t;
    el.style.color = alerta ? "#8a3b2e" : "";
    el.style.fontWeight = alerta ? "600" : "";
  }

  function avisar() {
    if (barra) return;
    barra = document.createElement("div");
    barra.setAttribute("role", "status");
    barra.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;max-width:520px;margin:0 auto;display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:#303631;color:#fff;font:14px/1.35 -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)";
    const t = document.createElement("span");
    t.textContent = "Chegaram dados de outro aparelho.";
    const b = document.createElement("button");
    b.textContent = "Atualizar";
    b.style.cssText = "flex:none;font:inherit;font-weight:600;padding:8px 12px;border-radius:9px;border:0;background:#fff;color:#303631;cursor:pointer";
    b.onclick = () => location.reload();
    barra.append(t, b);
    document.body.appendChild(barra);
  }

  // Depois de uma rodada que trouxe dados: o simulador relê as coleções e avisa o app, que se atualiza sozinho.
  // Se alguma coleção já tinha sido lida por uma tela que não acompanha mudanças, só recarregando: aparece o aviso.
  async function aplicar(out) {
    const rec = (out && out.recebidos) || [];
    if (!rec.length) return;
    try { for (const k of CACHES) localStorage.removeItem(k); } catch {}
    const cols = [...new Set(rec.filter(c => !c.startsWith("assets/")).map(c => c.split("/").slice(0, -1).join("/")))];
    const shim = window.__audisShim;
    if (!shim || !shim.recarregar) return;
    try { if ((await shim.recarregar(cols)).length) avisar(); } catch { avisar(); }
  }

  function agora() {
    if (rodando) return rodando;
    ultimaRodada = Date.now();
    rodando = (async () => {
      try {
        const r = await fetch("/__sinc/agora", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
        const out = r.ok ? await r.json() : null;
        await aplicar(out);
        return out;
      } catch { return null; }
      finally { rodando = null; pintar(await estado()); }
    })();
    return rodando;
  }

  async function ciclo() {
    const s = await estado();
    if (!s || !s.disponivel) return;
    pintar(s);
    if (s.escolher || rodando || s.rodando) return;
    const desde = Date.now() - ultimaRodada;
    if (s.erro) { if (desde > 30000) agora(); return; }
    if (s.pendentes && Date.now() - (s.ultimaEscrita || 0) > 3000) return void agora(); // espera o app parar de gravar
    if (!document.hidden && desde > 60000) agora();                                      // de minuto em minuto, vê se há novidade
  }

  window.AudisSincPagina = {
    // Antes de abrir o app: traz o que mudou nos outros aparelhos. Não segura a abertura por mais de "espera" ms.
    async inicio(espera, aoBuscar) {
      const s = await estado();
      if (!s || !s.disponivel) return false;
      pintar(s);
      setInterval(ciclo, 4000);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (Date.now() - ultimaRodada > 10000) agora(); } else if (ultimo && ultimo.pendentes) agora(); });
      window.addEventListener("online", () => agora());
      if (s.escolher) return true;
      if (aoBuscar) aoBuscar();
      await Promise.race([agora(), new Promise(ok => setTimeout(ok, espera || 8000))]);
      return true;
    },
  };
})();
