  // Ouvir (módulo 35): leitura em voz alta com a voz do próprio aparelho (speechSynthesis do navegador).
  // Não usa IA e não usa a internet. Usado pela Teoria (módulo 31) e pelos ramos dos mapas (módulo 29, __ovDoMapa).
  // A fila é feita de frases curtas, porque alguns navegadores cortam falas longas; os parágrafos servem
  // para destacar o trecho na tela e para voltar/avançar. Pausar cancela a fala e guarda a posição
  // (o "pause" do navegador não funciona no Android).
  // Com a tela bloqueada a leitura continua: veja __ovVivo (silêncio que mantém a página viva) e __ovSessao.
  // Vozes pagas: onde o servidor tem a chave da ElevenLabs ("el") ou do Google Cloud ("gg") (computador com .env,
  // ou Vercel com a senha neste aparelho), /__config lista as vozes em "vozes" e a leitura pode usar uma delas:
  // o app pede o áudio de um parágrafo de cada vez em /__voz (ia/voz.mjs), dizendo a fonte, e toca num <audio>.
  // As duas cobram por caractere (o Google só depois da cota grátis do mês); por isso o áudio de cada parágrafo fica
  // guardado neste aparelho (Cache API do navegador, "audis-voz-v1"), com a voz na chave: ouvir de novo o mesmo
  // texto com a mesma voz não gasta nada. Se o pedido falhar, a leitura segue com a voz do aparelho.
  // No claude.ai não há /__voz (a página não acessa a internet): lá só existe a voz do aparelho.
  // O tempo ouvido por dia e por matéria fica na coleção "ouvir" do banco (veja __ovT, logo abaixo), e os
  // caracteres pedidos às vozes pagas em cada mês também (veja __ovG).
  // Preferências no aparelho: audis:ov { v: velocidade, voz: nome da voz, fonte: "el" | "gg" | "gg2"… | "ap" }.
  var __ovS = { on: !1, play: !1, tit: "", pars: [], fila: [], i: 0, gen: 0, dorme: 0, dormeMin: 0, tm: 0, err: "", fim: !1, listeners: new Set() };
  var __ovLSK = "audis:ov",
    __ovVels = [0.8, 1, 1.25, 1.5, 1.75, 2],
    __ovSonos = [0, 15, 30, 60];
  // fontes: as vozes pagas ligadas no servidor, [{ id: "el" | "gg" | "gg2"…, nome, chave, tipo?, gratis?, sexo?: "f" | "m" }]
  var __ovSrv = { ok: null, p: null, fontes: [], cache: new Map() };
  var __ovGuarda = "audis-voz-v1",
    __ovGuardaMax = 1500;
  var __ovMudo = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  // Tempo ouvido: segundos de leitura tocando, por dia e por matéria (a disciplina do mapa).
  // Coleção "ouvir", documento "tempo": { dias: { "AAAA-MM-DD": { "<matéria>": segundos } } } (últimos 120 dias).
  // Conta o tempo de relógio com a leitura tocando (em 2x, 10 minutos ouvidos são 10 minutos).
  // O aparelho soma no que tem e grava a cada minuto e ao pausar; ao receber o banco, fica o maior valor de cada
  // matéria em cada dia (o tempo só cresce), para um aparelho não apagar o que o outro contou.
  var __ovT = { dias: {}, ready: !1, sujo: !1, ult: 0 };
  var __ovTLSK = "audis:ov-tempo";
  // Caracteres pedidos às vozes pagas em cada mês (o Google dá uma cota grátis por mês, por tipo de voz).
  // Documento "ouvir/gasto": { meses: { "AAAA-MM": { "<aparelho>": { "el" | "gg:<tipo>": caracteres } } } }
  // (as vozes do Google do mesmo tipo dividem a cota e a conta)
  // (últimos 3 meses). Cada aparelho só soma na sua parte; ao receber o banco vale o maior valor de cada parte,
  // e o total do mês é a soma dos aparelhos. Conta só o que este app pediu, não o que a conta do Google gastou fora.
  var __ovG = { meses: {}, tm: 0 };
  var __ovGLSK = "audis:ov-gasto";
  function __ovGJunta(m) {
    if (!m || typeof m != "object") return;
    for (let [mes, aps] of Object.entries(m)) {
      if (!/^\d{4}-\d\d$/.test(mes) || !aps || typeof aps != "object") continue;
      let o = (__ovG.meses[mes] ||= {});
      for (let [ap, ks] of Object.entries(aps)) {
        if (!ks || typeof ks != "object") continue;
        let a = (o[ap] ||= {});
        for (let [k, v] of Object.entries(ks)) typeof v == "number" && v > (a[k] || 0) && (a[k] = v);
      }
    }
  }
  function __ovGAparelho() {
    let id = __rdLS("audis:ov-aparelho", "");
    if (!/^[a-z0-9]{6,20}$/.test(id)) {
      id = Math.random().toString(36).slice(2, 12) || "aparelho";
      try {
        __rdSS("audis:ov-aparelho", id);
      } catch {}
    }
    return id;
  }
  // de que conta sai o gasto: "el", ou "gg:<tipo>" (cada tipo de voz do Google tem a sua cota)
  function __ovGConta(fid) {
    let f = __ovFonte(fid);
    return __ovEhGg(f) ? "gg:" + (f.tipo || "outra") : "el";
  }
  function __ovEhGg(f) {
    return !!f && /^gg\d*$/.test(f.id);
  }
  function __ovGSoma(fid, n) {
    let mes = ot(new Date()).slice(0, 7),
      a = ((__ovG.meses[mes] ||= {})[__ovGAparelho()] ||= {}),
      k = __ovGConta(fid);
    a[k] = (a[k] || 0) + n;
    __ovG.meses = Object.fromEntries(
      Object.entries(__ovG.meses)
        .sort((x, y) => (x[0] < y[0] ? 1 : -1))
        .slice(0, 3),
    );
    try {
      __rdSS(__ovGLSK, JSON.stringify(__ovG.meses));
    } catch {}
    // grava no banco alguns segundos depois do último pedido (um parágrafo puxa o seguinte logo em seguida)
    clearTimeout(__ovG.tm);
    __ovG.tm = setTimeout(() => {
      let meses = __ovG.meses;
      __qdQueue("ov:gasto", async () => {
        try {
          let db = await ka("db");
          db && (await db.doc("ouvir/gasto").set({ meses, up: __qdNow() }));
        } catch {}
      });
    }, 4e3);
  }
  // caracteres pedidos neste mês, somando os aparelhos
  function __ovGMes(fid) {
    let k = __ovGConta(fid),
      t = 0;
    for (let a of Object.values(__ovG.meses[ot(new Date()).slice(0, 7)] || {})) t += a[k] || 0;
    return t;
  }
  function __ovNum(n) {
    if (n < 1e3) return String(Math.round(n));
    if (n < 1e6) return Math.round(n / 1e3) + " mil";
    let m = Math.round(n / 1e5) / 10;
    return m.toLocaleString("pt-BR") + (m < 2 ? " milhão" : " milhões");
  }
  // horas de leitura que cabem em n caracteres (cerca de 900 caracteres por minuto em ritmo normal)
  function __ovCar(n) {
    return __ovNum(n) + (n >= 1e6 ? " de caracteres" : " caracteres");
  }
  function __ovHoras(n) {
    let h = n / 54e3;
    return h < 1 ? Math.round(h * 60) + " min" : Math.round(h) + " h";
  }
  // número curto para o leitor: 1 mil, 4 mi
  function __ovNumC(n) {
    if (n < 1e3) return String(Math.round(n));
    if (n < 1e6) return Math.round(n / 1e3) + " mil";
    return (Math.round(n / 1e5) / 10).toLocaleString("pt-BR") + " mi";
  }
  // gasto do mês da voz paga em uso, curto, para a linha do leitor (a explicação longa fica no title)
  function __ovGLinha(fid) {
    let f = __ovFonte(fid);
    if (!f) return "";
    let n = __ovGMes(fid);
    if (!__ovEhGg(f) || f.gratis == null) return `${__ovNumC(n)} no mês`;
    if (!f.gratis) return `${__ovNumC(n)} no mês, tudo pago`;
    return n <= f.gratis
      ? `${__ovNumC(n)} de ${__ovNumC(f.gratis)} grátis no mês (sobra ~${__ovHoras(f.gratis - n)})`
      : `${__ovNumC(n)} no mês: passou da cota grátis, o excedente é pago`;
  }
  function __ovGTitulo(fid) {
    let f = __ovFonte(fid);
    if (!f) return "";
    let nome = __ovEhGg(f) && f.tipo ? "Google " + f.tipo : f.nome; // a cota é do tipo, não de cada voz
    return `${nome} neste mês: ${__ovCar(__ovGMes(fid))} pedidos por este app.` + (__ovEhGg(f) && f.gratis ? ` Cota grátis: ${__ovCar(f.gratis)} por mês.` : "");
  }
  function __ovTJunta(d) {
    if (!d || typeof d != "object") return;
    for (let [dia, ms] of Object.entries(d)) {
      if (!/^\d{4}-\d\d-\d\d$/.test(dia) || !ms || typeof ms != "object") continue;
      let o = (__ovT.dias[dia] ||= {});
      for (let [m, v] of Object.entries(ms)) typeof v == "number" && v > (o[m] || 0) && (o[m] = v);
    }
  }
  function __ovTInit() {
    if (__ovT.ready) return;
    __ovT.ready = !0;
    try {
      __ovTJunta(JSON.parse(__rdLS(__ovTLSK, "null")));
    } catch {}
    try {
      __ovGJunta(JSON.parse(__rdLS(__ovGLSK, "null")));
    } catch {}
    (async () => {
      let db = await ka("db");
      if (!db) return;
      try {
        db.collection("ouvir")
          .limit(5)
          .onSnapshot(
            (snap) => {
              for (let d of snap.docs)
                d.exists && (d.id === "tempo" ? __ovTJunta(d.data()?.dias) : d.id === "gasto" && __ovGJunta(d.data()?.meses));
              __ovEmit();
            },
            () => {},
          );
      } catch {}
    })();
  }
  function __ovTGrava() {
    if (!__ovT.sujo) return;
    __ovT.sujo = !1;
    __ovT.ult = Date.now();
    let dias = Object.fromEntries(
      Object.entries(__ovT.dias)
        .sort((a, b) => (a[0] < b[0] ? 1 : -1))
        .slice(0, 120),
    );
    __ovT.dias = dias;
    __qdQueue("ov:tempo", async () => {
      try {
        let db = await ka("db");
        db && (await db.doc("ouvir/tempo").set({ dias, up: __qdNow() }));
      } catch {
        __ovT.sujo = !0;
      }
    });
  }
  // chamado a cada mudança do leitor e a cada 5 s: soma o intervalo que passou se a leitura estava tocando
  function __ovTick() {
    let S = __ovS,
      now = Date.now(),
      dt = S.tAnt ? (now - S.tAnt) / 1e3 : 0;
    if (S.tToca && dt > 0 && dt < 15) {
      let o = (__ovT.dias[ot(new Date())] ||= {}),
        m = S.disc || "Sem disciplina";
      o[m] = Math.round(((o[m] || 0) + dt) * 10) / 10;
      __ovT.sujo = !0;
      try {
        __rdSS(__ovTLSK, JSON.stringify(__ovT.dias));
      } catch {}
    }
    S.tAnt = now;
    S.tToca = S.on && S.play && !S.carrega;
    __ovT.sujo && (!S.tToca || now - __ovT.ult > 6e4) && __ovTGrava();
  }
  // segundos ouvidos nos últimos `n` dias (1 = só hoje), no total ou de uma matéria
  function __ovTSeg(n, disc) {
    let t = 0;
    for (let i = 0; i < n; i++) {
      let d = new Date();
      d.setDate(d.getDate() - i);
      let o = __ovT.dias[ot(d)] || {};
      t += disc ? o[disc] || 0 : Object.values(o).reduce((a, b) => a + b, 0);
    }
    return t;
  }
  function __ovTMin(s) {
    let m = Math.round(s / 60);
    return s < 1 ? "0 min" : m < 1 ? "menos de 1 min" : m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") + " min";
  }
  // quadro "Áudio ouvido": hoje e nos últimos 7 dias, no total e por matéria. Com `disc`, só a linha da matéria.
  function __OVTempo({ disc }) {
    __ovUse();
    let h = __rdR.createElement;
    if (disc)
      return h(
        "p",
        { className: "ov-t-linha" },
        h("b", null, __ovTMin(__ovTSeg(1, disc))),
        " de áudio hoje nesta matéria · ",
        __ovTMin(__ovTSeg(7, disc)),
        " nos últimos 7 dias",
      );
    let mats = new Set();
    for (let i = 0; i < 7; i++) {
      let d = new Date();
      d.setDate(d.getDate() - i);
      Object.keys(__ovT.dias[ot(d)] || {}).forEach((m) => mats.add(m));
    }
    let L = [...mats].map((m) => ({ m, h: __ovTSeg(1, m), s: __ovTSeg(7, m) })).sort((a, b) => b.h - a.h || b.s - a.s);
    if (!L.length && !__ovOk()) return null;
    return h(
      "section",
      { className: "ov-t" },
      h("span", { className: "small-label" }, "ÁUDIO OUVIDO"),
      h(
        "div",
        { className: "ov-t-num" },
        h("div", null, h("b", null, __ovTMin(__ovTSeg(1))), h("span", null, "hoje")),
        h("div", null, h("b", null, __ovTMin(__ovTSeg(7))), h("span", null, "nos últimos 7 dias")),
      ),
      L.length
        ? h(
            "table",
            null,
            h("thead", null, h("tr", null, h("th", null, "Matéria"), h("th", null, "Hoje"), h("th", null, "7 dias"))),
            h(
              "tbody",
              null,
              L.map((x) => h("tr", { key: x.m }, h("td", null, x.m), h("td", null, __ovTMin(x.h)), h("td", null, __ovTMin(x.s)))),
            ),
          )
        : h("p", { className: "meta" }, "Conta o tempo com a leitura em voz alta tocando. Ainda não há nada nos últimos 7 dias."),
    );
  }
  // gráfico "Minutos ouvidos por dia" (tela Hoje): uma barra por dia, nos últimos 7, 30 ou 90 dias.
  // Tocar ou passar o mouse numa barra mostra o dia e o tempo. O período escolhido fica em audis:ov-graf.
  function __OVGraf() {
    __ovUse();
    let h = __rdR.createElement,
      [n, setN] = __rdR.useState(() => {
        let v = Number(__rdLS("audis:ov-graf", "7"));
        return [7, 30, 90].includes(v) ? v : 7;
      }),
      [sel, setSel] = __rdR.useState(-1),
      sem = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"],
      dias = Array.from({ length: n }, (_, i) => {
        let d = new Date();
        d.setDate(d.getDate() - (n - 1 - i));
        let k = ot(d);
        return { k, s: Object.values(__ovT.dias[k] || {}).reduce((a, b) => a + b, 0), r: `${sem[d.getDay()]}, ${__mpBR(k)}` };
      }),
      total = dias.reduce((a, d) => a + d.s, 0),
      com = dias.filter((d) => d.s >= 1).length;
    if (!total && !Object.keys(__ovT.dias).length && !__ovOk()) return null;
    // topo da escala: um número redondo de minutos acima do maior dia
    let maxMin = Math.max(...dias.map((d) => d.s)) / 60,
      topo = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440].find((v) => v >= maxMin) || 1440,
      marcas = n === 7 ? dias.map((_, i) => i) : [0, Math.floor((n - 1) / 3), Math.floor(((n - 1) * 2) / 3), n - 1],
      foco = sel >= 0 && sel < n ? dias[sel] : null,
      eixo = (v) => (v < 60 ? String(v).replace(".", ",") + " min" : v % 60 ? (v / 60).toFixed(1).replace(".", ",") + " h" : v / 60 + " h");
    return h(
      "section",
      { className: "ov-g" },
      h(
        "div",
        { className: "ov-g-top" },
        h("div", null, h("span", { className: "small-label" }, "ÁUDIO"), h("h2", null, "Minutos ouvidos por dia")),
        h(
          "div",
          { className: "ed-filtro", role: "group", "aria-label": "Período do gráfico" },
          [7, 30, 90].map((v) =>
            h(
              "button",
              {
                key: v,
                type: "button",
                className: n === v ? "on" : "",
                "aria-pressed": n === v,
                onClick: () => {
                  setN(v);
                  setSel(-1);
                  __rdSS("audis:ov-graf", String(v));
                },
              },
              v + " dias",
            ),
          ),
        ),
      ),
      h(
        "p",
        { className: "ov-g-res", role: "status" },
        foco
          ? h(__rdR.Fragment, null, h("b", null, __ovTMin(foco.s)), " · ", foco.r)
          : h(
              __rdR.Fragment,
              null,
              h("b", null, __ovTMin(total)),
              ` nos últimos ${n} dias`,
              com ? ` · ${com} ${com === 1 ? "dia com áudio" : "dias com áudio"} · média de ${__ovTMin(total / n)} por dia` : "",
            ),
      ),
      h(
        "div",
        { className: "ov-g-area", "aria-hidden": !0 },
        h("div", { className: "ov-g-eixo" }, h("span", null, eixo(topo)), h("span", null, eixo(topo / 2)), h("span", null, "0")),
        h(
          "div",
          { className: "ov-g-plot n" + n, onMouseLeave: () => setSel(-1) },
          dias.map((d, i) =>
            h(
              "button",
              {
                key: d.k,
                type: "button",
                tabIndex: -1,
                className: i === sel ? "on" : "",
                title: `${d.r}: ${__ovTMin(d.s)}`,
                onMouseEnter: () => setSel(i),
                onClick: () => setSel(i === sel ? -1 : i),
              },
              d.s >= 1 ? h("i", { style: { height: Math.max(2, (d.s / 60 / topo) * 100) + "%" } }) : null,
            ),
          ),
        ),
      ),
      h(
        "div",
        { className: "ov-g-dias", "aria-hidden": !0 },
        marcas.map((i, j) =>
          h("span", { key: i, style: { left: ((i + 0.5) / n) * 100 + "%" }, className: n === 7 ? "" : j === 0 ? "ini" : j === marcas.length - 1 ? "fim" : "" }, n === 7 ? sem[new Date(dias[i].k + "T12:00").getDay()] : __mpBR(dias[i].k)),
        ),
      ),
      h(
        "details",
        { className: "ov-g-tab" },
        h("summary", null, "Ver em tabela"),
        h(
          "table",
          null,
          h("thead", null, h("tr", null, h("th", null, "Dia"), h("th", null, "Tempo ouvido"))),
          h(
            "tbody",
            null,
            [...dias].reverse().filter((d) => d.s >= 1).map((d) => h("tr", { key: d.k }, h("td", null, d.r), h("td", null, __ovTMin(d.s)))),
          ),
        ),
        com ? null : h("p", { className: "meta" }, "Nenhum dia com áudio neste período."),
      ),
      total ? null : h("p", { className: "meta" }, "O app conta o tempo com a leitura em voz alta da Teoria ou de um mapa tocando."),
    );
  }
  function __ovAp() {
    return typeof window != "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance == "function";
  }
  function __ovOk() {
    return __ovAp() || !!__ovSrv.ok;
  }
  // pergunta uma vez ao servidor quais vozes pagas existem
  function __ovSrvInit() {
    __ovSrv.p ||= fetch("/__config")
      .then((r) => r.json())
      .then((c) => {
        let fs = Array.isArray(c?.vozes)
          ? c.vozes.filter((f) => /^(el|gg\d*)$/.test(f?.id) && typeof f.chave == "string")
          : [];
        // servidor ou service worker de antes do Google: só dizia se havia a ElevenLabs
        if (!Array.isArray(c?.vozes) && c?.voz === !0) fs = [{ id: "el", nome: "ElevenLabs", chave: String(c.vozChave || "") }];
        __ovSrv.fontes = fs.map((f) => ({ ...f, nome: String(f.nome || (__ovEhGg(f) ? "Google" : "ElevenLabs")) }));
        __ovSrv.ok = fs.length > 0;
      })
      .catch(() => (__ovSrv.ok = !1))
      .then(__ovEmit);
  }
  function __ovFonte(id) {
    return __ovSrv.fontes.find((f) => f.id === id) || null;
  }
  // há voz paga neste endereço? Então só elas são oferecidas: a voz do aparelho fica para onde não há nenhuma
  // (claude.ai, GitHub Pages, servidor sem chave)
  function __ovSoPagas() {
    return !!__ovSrv.ok && __ovSrv.fontes.length > 0;
  }
  // a voz paga em uso ("el", "gg", "gg2"…), ou "" para a voz do aparelho
  function __ovUsaEl() {
    if (!__ovSoPagas()) return "";
    let fs = __ovSrv.fontes;
    return (__ovFonte(__ovCfg().fonte) || fs[0]).id;
  }
  function __ovNomeEl(fid = __ovS.el) {
    return __ovFonte(fid)?.nome || "voz paga";
  }
  function __ovAudio() {
    return (__ovS.au ||= new Audio());
  }
  // onde o áudio de um trecho fica guardado no aparelho: muda com o texto, a voz e o modelo
  async function __ovGuardaChave(x, chave) {
    if (typeof caches == "undefined" || !globalThis.crypto?.subtle) return null;
    let d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave + "|" + x));
    return "/voz-guardada/" + Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  // áudio de um trecho: o que já está guardado no aparelho ou, se não houver, um pedido à voz paga fid
  async function __ovAudioDe(x, fid) {
    let k = null,
      g = null,
      chave = __ovFonte(fid)?.chave || "";
    try {
      k = await __ovGuardaChave(x, chave);
      g = k ? await caches.open(__ovGuarda) : null;
      let r = g ? await g.match(k) : null;
      if (g && !r && chave && fid === "el") {
        // áudio guardado quando o aparelho ainda não sabia qual era a voz (logo depois de uma atualização do app,
        // o service worker antigo não informava): aproveita e passa para a chave certa, sem pedir de novo
        let k0 = await __ovGuardaChave(x, "");
        r = await g.match(k0);
        if (r) {
          await g.put(k, r.clone());
          await g.delete(k0);
        }
      }
      if (r) {
        let b = await r.blob();
        if (b.size) return b;
      }
    } catch {}
    let r = await fetch("/__voz", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: x, fonte: fid }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || `A voz ${__ovNomeEl(fid)} não respondeu.`);
    let b = await r.blob();
    // só aqui há gasto: o leitor mostra quantos caracteres foram pedidos nesta leitura e no mês
    __ovS.pedidos = (__ovS.pedidos || 0) + x.length;
    __ovGSoma(fid, x.length);
    __ovEmit();
    if (g && b.size)
      try {
        await g.put(k, new Response(b, { headers: { "content-type": b.type || "audio/mpeg" } }));
        // limite do que fica guardado: ao passar dele, saem os trechos mais antigos
        let ks = await g.keys();
        if (ks.length > __ovGuardaMax) for (let q of ks.slice(0, ks.length - __ovGuardaMax + 100)) await g.delete(q);
      } catch {}
    return b;
  }
  // devolve o endereço local do áudio de um trecho na voz paga em uso (um pedido por trecho enquanto a leitura está aberta)
  function __ovBusca(x, fid = __ovS.el) {
    let c = __ovSrv.cache,
      k = fid + "|" + x;
    if (!c.has(k))
      c.set(
        k,
        __ovAudioDe(x, fid)
          .then((b) => URL.createObjectURL(b))
          .catch((e) => {
            c.delete(k);
            throw e;
          }),
      );
    return c.get(k);
  }
  // Tela bloqueada: o celular congela a página assim que nenhum som está tocando. A voz do aparelho não conta
  // como som da página, e entre um parágrafo e outro da ElevenLabs o <audio> fica parado por um instante; nos dois
  // casos a leitura morria no fim do trecho. Por isso, enquanto a leitura toca, um segundo <audio> repete 10 s de
  // silêncio: a página segue viva e passa de um trecho para o outro. Começa em __ovTocar (dentro do toque do aluno)
  // e para em __ovEmit quando a leitura não está mais tocando.
  function __ovVivo(on) {
    let S = __ovS;
    try {
      if (!on) {
        S.vivo && !S.vivo.paused && S.vivo.pause();
        return;
      }
      if (!S.vivo) {
        // WAV de 44,1 kHz, 16 bits, mono: o mesmo padrão do áudio da ElevenLabs (mp3_44100). Com um silêncio de
        // 8 kHz, o celular baixava a qualidade de tudo o que tocava junto, e a voz saía abafada.
        let n = 44100 * 2 * 10,
          b = new Uint8Array(44 + n),
          d = new DataView(b.buffer),
          txt = (o, t) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
        txt(0, "RIFF");
        d.setUint32(4, 36 + n, !0);
        txt(8, "WAVEfmt ");
        d.setUint32(16, 16, !0);
        d.setUint16(20, 1, !0);
        d.setUint16(22, 1, !0);
        d.setUint32(24, 44100, !0);
        d.setUint32(28, 88200, !0);
        d.setUint16(32, 2, !0);
        d.setUint16(34, 16, !0);
        txt(36, "data");
        d.setUint32(40, n, !0);
        S.vivo = new Audio(URL.createObjectURL(new Blob([b], { type: "audio/wav" })));
        S.vivo.loop = !0;
      }
      S.vivo.paused && S.vivo.play().catch(() => {});
    } catch {}
  }
  // Tela de bloqueio e fone: mostra o que está sendo lido e liga os botões de tocar, pausar e pular parágrafo.
  function __ovSessao() {
    let S = __ovS,
      ms = typeof navigator != "undefined" && navigator.mediaSession;
    if (!ms) return;
    let acoes = { play: __ovTocar, pause: __ovPausar, previoustrack: () => __ovPular(-1), nexttrack: () => __ovPular(1) },
      liga = (on) => {
        for (let [k, f] of Object.entries(acoes))
          try {
            ms.setActionHandler(k, on ? f : null);
          } catch {}
      };
    try {
      if (!S.on) {
        if (!S.msK) return;
        S.msK = "";
        liga(!1);
        ms.metadata = null;
        ms.playbackState = "none";
        return;
      }
      let par = S.pars[S.fila[S.i]?.p],
        caps = S.de || new Set(S.pars.map((p) => p.cap)).size,
        k = "1|" + S.tit + "|" + (par ? par.cap : "");
      if (k !== S.msK) {
        S.msK || liga(!0);
        S.msK = k;
        typeof MediaMetadata == "function" &&
          (ms.metadata = new MediaMetadata({
            title: S.tit || "Leitura em voz alta",
            artist: par && caps > 1 ? `${S.rot || "capítulo"} ${par.cap + 1} de ${caps}` : "",
            album: S.disc || "Audis Lab",
          }));
      }
      ms.playbackState = S.play ? "playing" : "paused";
    } catch {}
  }
  function __ovEmit() {
    __ovTick();
    __ovS.play || __ovVivo(!1);
    __ovSessao();
    __ovS.listeners.forEach((f) => {
      try {
        f();
      } catch {}
    });
  }
  function __ovCfg() {
    try {
      let c = JSON.parse(__rdLS(__ovLSK, "null"));
      return { v: __ovVels.includes(c?.v) ? c.v : 1, voz: typeof c?.voz == "string" ? c.voz : "", fonte: /^(ap|gg\d*)$/.test(c?.fonte) ? c.fonte : "el", aj: c?.aj === !0 };
    } catch {
      return { v: 1, voz: "", fonte: "el", aj: !1 };
    }
  }
  function __ovSetCfg(p) {
    __rdSS(__ovLSK, JSON.stringify({ ...__ovCfg(), ...p }));
  }
  // vozes em português do aparelho, as do Brasil primeiro
  function __ovVozes() {
    try {
      return (__ovAp() ? speechSynthesis.getVoices() : [])
        .filter((v) => /^pt/i.test(v.lang))
        .sort((a, b) => /br/i.test(b.lang) - /br/i.test(a.lang) || a.name.localeCompare(b.name));
    } catch {
      return [];
    }
  }
  // texto como se fala: abre as abreviações mais comuns de texto jurídico
  function __ovFalado(t) {
    return String(t || "")
      .replace(/\{\{|\}\}/g, "")
      .replace(/\barts\.\s*/gi, "artigos ")
      .replace(/\bart\.\s*/gi, "artigo ")
      .replace(/§§\s*/g, "parágrafos ")
      .replace(/§\s*/g, "parágrafo ")
      .replace(/\bn[º°]\s*/gi, "número ")
      .replace(/\binc\.\s*/gi, "inciso ")
      .replace(/\bc\/c\b/gi, "combinado com")
      .replace(/\bp\.\s*ex\.\s*/gi, "por exemplo ")
      .replace(/\s+/g, " ")
      .trim();
  }
  function __ovFrases(t) {
    let out = [];
    for (let f of __ovFalado(t).match(/[^.!?;]+[.!?;]*["”’)\]]*\s*/g) || []) {
      f = f.trim();
      if (!f) continue;
      // frase muito longa: quebra nas vírgulas
      while (f.length > 240) {
        let k = f.lastIndexOf(",", 220);
        k < 60 && (k = f.lastIndexOf(" ", 220));
        if (k < 1) break;
        out.push(f.slice(0, k + 1).trim());
        f = f.slice(k + 1).trim();
      }
      // pedaço curto demais (ex.: "1.") vai junto com o anterior
      out.length && (f.length < 12 || out.at(-1).length < 12) && out.at(-1).length + f.length < 240
        ? (out[out.length - 1] += " " + f)
        : out.push(f);
    }
    return out;
  }
  // parágrafos da Teoria: o título de cada capítulo e os seus blocos. Os ids são os dos elementos na tela.
  function __ovDaTeoria(caps, titulo) {
    return caps.flatMap((c, i) => {
      let k = __teChave(c);
      return [
        { id: "te-h-" + k, cap: i, x: `Capítulo ${i + 1}. ${titulo(c)}.` },
        ...c.bl.map((b, j) => ({ id: "te-b-" + k + "-" + j, cap: i, x: (b.k === "c" ? "Complemento. " : "") + b.x })),
      ];
    });
  }
  // parágrafos de um mapa: o nome de cada ramo e as suas afirmações, página por página (cap = posição da página).
  // Os ids são os dos elementos em __MPRamos; `pg` diz de que página é o trecho, para a tela acompanhar a leitura.
  function __ovDoMapa(map) {
    let varias = map.pags.length > 1;
    return map.pags.flatMap((p, i) =>
      __mpRead(p)
        ? [
            ...(varias ? [{ id: "", cap: i, pg: p.id, x: `Página ${i + 1}.` }] : []),
            ...p.ramos.flatMap((b) => [
              { id: "mp-r-" + b.id, cap: i, pg: p.id, x: b.t + "." },
              ...b.itens.map((x) => ({ id: "mp-i-" + x.id, cap: i, pg: p.id, x: (x.m && __mpMarks[x.m] ? __mpMarks[x.m] + ". " : "") + x.x })),
            ]),
          ]
        : [],
    );
  }
  // trechos para a voz paga: o parágrafo inteiro (a entonação fica melhor), partido só se for muito longo
  function __ovPedacos(t) {
    let out = [""];
    for (let f of __ovFrases(t)) out.at(-1).length + f.length > 2000 ? out.push(f) : (out[out.length - 1] += (out.at(-1) ? " " : "") + f);
    return out.filter(Boolean);
  }
  // monta a fila conforme a voz em uso e posiciona no começo do parágrafo p
  function __ovMontar(p) {
    let S = __ovS,
      n = 0;
    S.el = __ovUsaEl();
    S.fila = S.pars.flatMap((q, pi) => (S.el ? __ovPedacos(q.x) : __ovFrases(q.x)).map((x) => ({ p: pi, x })));
    S.fila.forEach((f) => ((f.a = n), (n += f.x.length)));
    S.total = n;
    S.auI = -1;
    S.i = Math.max(0, S.fila.findIndex((f) => f.p >= p));
  }
  // op: { rot: nome de cada parte no leitor ("capítulo" se faltar), de: quantas partes há ao todo }
  function __ovAbrir(tit, pars, cap, disc, op) {
    let S = __ovS;
    S.pars = pars;
    S.tit = tit;
    S.disc = disc || "";
    S.rot = op?.rot || "capítulo";
    S.de = op?.de || 0;
    clearInterval(S.tIv);
    S.tIv = setInterval(__ovEmit, 5e3);
    S.on = !0;
    S.err = S.aviso = "";
    S.fim = !1;
    S.pedidos = 0;
    let ini = Math.max(0, cap ? pars.findIndex((p) => p.cap === cap) : 0);
    if (__ovSrv.ok !== !1) {
      // libera o áudio dentro do toque do aluno (alguns celulares só tocam som iniciado por um toque)
      let a = __ovAudio();
      a.onended = a.onerror = a.ontimeupdate = null;
      a.src = __ovMudo;
      a.play().catch(() => {});
    }
    if (__ovSrv.ok === null && __ovSrv.p) {
      // ainda não se sabe se há voz paga: espera a resposta, para não começar com a voz do aparelho
      let g = ++S.gen;
      S.fila = [];
      S.carrega = !0;
      __ovEmit();
      __ovSrv.p.then(() => {
        if (g !== S.gen || !S.on) return;
        S.carrega = !1;
        __ovMontar(ini);
        __ovTocar();
      });
      return;
    }
    __ovMontar(ini);
    __ovTocar();
  }
  function __ovLigar(a, g) {
    let S = __ovS;
    a.onended = () => {
      if (g !== S.gen) return;
      S.i++;
      __ovEmit();
      __ovFalar();
    };
    a.onerror = () => g === S.gen && __ovSemEl(`O áudio da voz ${__ovNomeEl()} não tocou.`);
    // adianta o próximo trecho só quando o atual está acabando: parar no meio não paga por um parágrafo não ouvido
    let i = S.i;
    a.ontimeupdate = () => {
      if (g !== S.gen || !(a.duration > 0) || (a.duration - a.currentTime) / (a.playbackRate || 1) > 12) return;
      a.ontimeupdate = null;
      S.fila[i + 1] && __ovBusca(S.fila[i + 1].x, __ovFonteDe(S.fila[i + 1])).catch(() => {});
    };
  }
  // Duas vozes: um parágrafo com `v` é fala do Podcast (módulo 45), 0 Ana (voz feminina) ou 1 Beto (masculina).
  // A voz escolhida no leitor lê quem combina com ela; o outro fica com uma voz paga do gênero certo, de preferência
  // da mesma conta de gasto (mesma cota) ou, se não houver, de outro tipo do Google com cota grátis sobrando no mês.
  // Sem voz do gênero certo, vale outra voz da mesma conta, só para os dois não soarem iguais; senão, a escolhida.
  function __ovFonteDe(f) {
    let S = __ovS,
      v = S.pars[f.p]?.v,
      base = __ovFonte(S.el);
    if (v == null || !base) return S.el;
    let sexo = v ? "m" : "f";
    if (base.sexo === sexo) return S.el;
    let conta = __ovGConta(S.el),
      outras = __ovSrv.fontes.filter((o) => o.id !== S.el),
      mesma = outras.filter((o) => __ovGConta(o.id) === conta),
      certa =
        mesma.find((o) => o.sexo === sexo) ||
        (__ovEhGg(base) && outras.find((o) => __ovEhGg(o) && o.sexo === sexo && o.gratis > 0 && __ovGMes(o.id) < o.gratis));
    // sem saber o gênero da escolhida, só Beto muda de voz
    return (certa || (base.sexo || v ? mesma[0] : null) || base).id;
  }
  // gênero de uma voz do aparelho pelo nome ("f", "m" ou "" se não dá para saber)
  function __ovSexoAp(v) {
    let n = String(v?.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return /female|feminin|luciana|francisca|maria|heloisa|leticia|fernanda|joana|catarina|raquel|camila|vitoria|thalita|brenda|elza|giovanna|leila|manuela|yara|flo\b|sandy|shelley|grandma|google portugues/.test(n)
      ? "f"
      : /\bmale|masculin|daniel|antonio|felipe|ricardo|cristiano|duarte|donato|fabio|humberto|julio|nicolau|valerio|eddy|reed|rocko|grandpa/.test(n)
        ? "m"
        : "";
  }
  // o mesmo para a voz do aparelho: { voz, grave }, onde `grave` pede um tom mais baixo (Beto sem voz própria)
  function __ovVozAp(vozes, voz, v) {
    if (v == null || !voz) return { voz, grave: v === 1 };
    let sexo = v ? "m" : "f",
      s = __ovSexoAp(voz);
    if (s === sexo) return { voz, grave: !1 };
    let outras = vozes.filter((o) => o !== voz && o.lang === voz.lang),
      certa = outras.find((o) => __ovSexoAp(o) === sexo);
    if (certa) return { voz: certa, grave: !1 };
    // não há voz do gênero certo: Beto fica com uma que não se sabe qual é, ou com a mesma num tom mais grave
    let neutra = v ? outras.find((o) => !__ovSexoAp(o)) : null;
    return { voz: neutra || voz, grave: !!v && !neutra };
  }
  // a voz paga falhou: para no mesmo parágrafo e avisa; tocar de novo tenta outra vez a mesma voz
  // (a voz do aparelho não entra no lugar: onde há voz paga, ela não é usada)
  function __ovSemEl(motivo) {
    let S = __ovS;
    S.gen++;
    S.carrega = S.play = !1;
    S.au?.pause();
    S.err = motivo + " Toque em ouvir para tentar de novo.";
    __ovEmit();
  }
  function __ovFalarEl() {
    let S = __ovS,
      g = ++S.gen,
      f = S.fila[S.i],
      a = __ovAudio();
    a.pause();
    if (!f) {
      S.play = S.carrega = !1;
      S.fim = !0;
      S.i = 0;
      __ovEmit();
      return;
    }
    let i = S.i;
    S.carrega = !0;
    __ovEmit();
    __ovBusca(f.x, __ovFonteDe(f))
      .then((url) => {
        if (g !== S.gen) return;
        S.carrega = !1;
        S.auI = i;
        a.src = url;
        a.playbackRate = __ovCfg().v;
        __ovLigar(a, g);
        __ovEmit();
        return a.play();
      })
      .catch((e) => {
        if (g !== S.gen) return;
        if (e?.name === "NotAllowedError") {
          S.play = S.carrega = !1;
          S.err = "Toque em ouvir para começar.";
          __ovEmit();
        } else __ovSemEl((e && e.message) || `A voz ${__ovNomeEl()} não respondeu.`);
      });
  }
  function __ovFalar() {
    if (__ovS.el) return __ovFalarEl();
    let S = __ovS,
      g = ++S.gen,
      f = S.fila[S.i];
    if (!f) {
      S.play = !1;
      S.fim = !0;
      S.i = 0;
      __ovEmit();
      return;
    }
    let cfg = __ovCfg(),
      vozes = __ovVozes(),
      voz = vozes.find((v) => v.name === cfg.voz) || vozes[0] || null,
      u = new SpeechSynthesisUtterance(f.x);
    u.lang = voz ? voz.lang : "pt-BR";
    let quem = __ovVozAp(vozes, voz, S.pars[f.p]?.v);
    quem.voz && (u.voice = quem.voz);
    quem.grave && (u.pitch = 0.75);
    u.rate = cfg.v;
    u.onend = () => {
      if (g !== S.gen) return;
      S.i++;
      __ovEmit();
      __ovFalar();
    };
    u.onerror = (e) => {
      if (g !== S.gen || e.error === "interrupted" || e.error === "canceled") return;
      S.play = !1;
      S.err = "O aparelho não conseguiu ler em voz alta agora.";
      __ovEmit();
    };
    S.u = u; // alguns navegadores descartam a fala se não houver referência a ela
    try {
      if (speechSynthesis.speaking || speechSynthesis.pending) {
        speechSynthesis.cancel();
        setTimeout(() => g === S.gen && speechSynthesis.speak(u), 80);
      } else speechSynthesis.speak(u);
    } catch {
      S.play = !1;
      S.err = "O aparelho não conseguiu ler em voz alta agora.";
    }
    __ovEmit();
  }
  function __ovTocar() {
    let S = __ovS;
    S.play = !0;
    S.err = "";
    S.fim = !1;
    __ovVivo(!0);
    if (S.el && S.auI === S.i && !__ovAudio().ended) {
      // continua o áudio de onde parou
      let a = __ovAudio();
      __ovLigar(a, ++S.gen);
      a.playbackRate = __ovCfg().v;
      a.play().catch(() => {});
      __ovEmit();
    } else __ovFalar();
  }
  function __ovPausar() {
    __ovS.gen++;
    __ovS.play = __ovS.carrega = !1;
    __ovS.au?.pause();
    try {
      __ovAp() && speechSynthesis.cancel();
    } catch {}
    __ovEmit();
  }
  // vai para o início de um parágrafo (d = -1 anterior, +1 próximo). Voltar no meio de um parágrafo recomeça o mesmo.
  function __ovPular(d) {
    let S = __ovS,
      p = S.fila[S.i]?.p ?? 0,
      ini = S.fila.findIndex((f) => f.p === p),
      meio = S.i > ini || (S.el && S.auI === S.i && S.au?.currentTime > 3),
      alvo = d < 0 ? (meio ? p : p - 1) : p + 1,
      k = S.fila.findIndex((f) => f.p >= alvo);
    if (d > 0 && k < 0) return;
    S.i = Math.max(0, k);
    S.fim = !1;
    S.auI = -1;
    S.play ? __ovFalar() : __ovEmit();
  }
  function __ovVel() {
    let v = __ovCfg().v;
    __ovSetCfg({ v: __ovVels[(__ovVels.indexOf(v) + 1) % __ovVels.length] });
    if (__ovS.el) {
      __ovAudio().playbackRate = __ovCfg().v;
      return __ovEmit();
    }
    __ovS.play ? __ovFalar() : __ovEmit();
  }
  function __ovSono() {
    let S = __ovS,
      m = __ovSonos[(__ovSonos.indexOf(S.dormeMin) + 1) % __ovSonos.length];
    clearTimeout(S.tm);
    S.dormeMin = m;
    S.dorme = m ? Date.now() + m * 6e4 : 0;
    m &&
      (S.tm = setTimeout(() => {
        S.dormeMin = 0;
        S.dorme = 0;
        __ovPausar();
      }, m * 6e4));
    __ovEmit();
  }
  function __ovFechar() {
    let S = __ovS;
    clearTimeout(S.tm);
    clearInterval(S.tIv);
    S.gen++;
    S.on = S.play = S.carrega = !1;
    S.dorme = S.dormeMin = 0;
    S.pars = [];
    S.fila = [];
    S.i = 0;
    if (S.au) {
      S.au.pause();
      S.au.onended = S.au.onerror = S.au.ontimeupdate = null;
      S.au.removeAttribute("src");
    }
    __ovSrv.cache.forEach((u) => u.then((x) => URL.revokeObjectURL(x)).catch(() => {}));
    __ovSrv.cache.clear();
    try {
      __ovAp() && speechSynthesis.cancel();
    } catch {}
    __ovEmit();
  }
  function __ovUse() {
    let [, f] = __rdR.useReducer((x) => x + 1, 0);
    __rdR.useEffect(() => {
      __ovS.listeners.add(f);
      __ovSrvInit();
      __ovTInit();
      // as vozes chegam depois da página em alguns navegadores
      let ok = __ovAp();
      ok && speechSynthesis.addEventListener?.("voiceschanged", f);
      return () => {
        __ovS.listeners.delete(f);
        ok && speechSynthesis.removeEventListener?.("voiceschanged", f);
      };
    }, []);
  }
  function __ovIc(d, fill) {
    let h = __rdR.createElement;
    return h(
      "svg",
      {
        width: 22,
        height: 22,
        viewBox: "0 0 24 24",
        fill: fill ? "currentColor" : "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": !0,
      },
      d.map((x, i) => h("path", { key: i, d: x })),
    );
  }
  // botão que começa a leitura (cap: índice do capítulo; sem ele, do início)
  function __OVBtn({ tit, pars, cap, disc, op, className, children }) {
    __ovUse();
    if (!__ovOk() || !pars.length) return null;
    return __rdR.createElement(
      "button",
      { type: "button", className, onClick: () => __ovAbrir(tit, pars, cap || 0, disc, op) },
      children,
    );
  }
  // barra do leitor: fica presa ao fim da tela enquanto a leitura está aberta
  function __OVPlayer() {
    __ovUse();
    let h = __rdR.createElement,
      S = __ovS,
      f = S.fila[S.i],
      par = f ? S.pars[f.p] : null,
      pid = S.on && par ? par.id : "";
    __rdR.useEffect(() => () => __ovFechar(), []);
    __rdR.useEffect(() => {
      pid && S.play && document.getElementById(pid)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, [pid]);
    if (!S.on) return null;
    let cfg = __ovCfg(),
      vozes = __ovVozes(),
      caps = S.de || new Set(S.pars.map((p) => p.cap)).size,
      feito = S.fim ? 1 : f && S.total ? f.a / S.total : 0,
      seg = f && !S.fim ? (S.total - f.a) / (15 * cfg.v) : 0,
      resta = S.fim ? "Fim da leitura" : seg < 50 ? "falta menos de 1 min" : `faltam ${Math.round(seg / 60) || 1} min`,
      // a voz e o gasto ficam recolhidos atrás do botão de ajustes (preferência em audis:ov)
      temAj = !!S.el || (__ovSoPagas() ? __ovSrv.fontes.length : vozes.length) > 1,
      css = pid && window.CSS?.escape ? `#${CSS.escape(pid)}{background:#eef1ea;box-shadow:-10px 0 0 #eef1ea,10px 0 0 #eef1ea,-13px 0 0 #516a43;border-radius:2px}` : "";
    return h(
      "div",
      { className: "ov", role: "region", "aria-label": "Leitura em voz alta" },
      css ? h("style", null, css) : null,
      h(
        "div",
        { className: "ov-top" },
        h(
          "span",
          { className: "ov-tit" },
          h("b", null, S.tit),
          par && caps > 1 ? h("small", null, S.rot || "capítulo", " ", par.cap + 1, " de ", caps) : null,
        ),
        temAj
          ? h(
              "button",
              {
                type: "button",
                className: "ov-ic" + (cfg.aj ? " on" : ""),
                "aria-label": "Voz e gasto",
                "aria-expanded": cfg.aj,
                title: "Voz e gasto",
                onClick: () => (__ovSetCfg({ aj: !cfg.aj }), __ovEmit()),
              },
              __ovIc(["M20 7h-9", "M14 17H5", "M10 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0", "M20 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0"]),
            )
          : null,
        h(
          "button",
          { type: "button", className: "ov-ic", "aria-label": "Fechar a leitura", onClick: __ovFechar },
          __ovIc(["M18 6 6 18", "m6 6 12 12"]),
        ),
      ),
      h(
        "span",
        { className: "ov-bar", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(feito * 100) },
        h("i", { style: { width: feito * 100 + "%" } }),
      ),
      h(
        "span",
        { className: "ov-resta" },
        S.err || (S.carrega ? "preparando a voz…" : resta),
        " · hoje ",
        __ovTMin(__ovTSeg(1)),
        // a matéria só aparece quando o dia teve áudio de outras também
        S.disc && __ovTMin(__ovTSeg(1, S.disc)) !== __ovTMin(__ovTSeg(1)) ? ` (${__ovTMin(__ovTSeg(1, S.disc))} nesta matéria)` : "",
      ),
      S.aviso ? h("span", { className: "ov-resta" }, S.aviso) : null,
      cfg.aj && S.el && !S.carrega && !S.err
        ? h(
            "span",
            {
              className: "ov-gasto",
              title: `${__ovNomeEl()}: só o texto novo é cobrado; o que já foi ouvido fica guardado no aparelho e não gasta. ${__ovGTitulo(S.el)}`,
            },
            `${__ovNumC(S.pedidos || 0)} caracteres nesta leitura`,
            __ovEhGg(__ovFonte(S.el)) || __ovGMes(S.el) > 0 ? " · " + __ovGLinha(S.el) : "",
          )
        : null,
      h(
        "div",
        { className: "ov-ctl" },
        h(
          "button",
          { type: "button", className: "ov-txt", "aria-label": "Velocidade da leitura", onClick: __ovVel },
          String(cfg.v).replace(".", ","),
          "x",
        ),
        h(
          "button",
          { type: "button", className: "ov-ic", "aria-label": "Parágrafo anterior", onClick: () => __ovPular(-1) },
          __ovIc(["m17 18-6-6 6-6", "M7 6v12"]),
        ),
        h(
          "button",
          {
            type: "button",
            className: "ov-play",
            "aria-label": S.play ? "Pausar" : "Ouvir",
            onClick: () => (S.play ? __ovPausar() : __ovTocar()),
          },
          S.play ? __ovIc(["M7 5h3v14H7z", "M14 5h3v14h-3z"], !0) : __ovIc(["M8 5v14l11-7z"], !0),
        ),
        h(
          "button",
          { type: "button", className: "ov-ic", "aria-label": "Próximo parágrafo", onClick: () => __ovPular(1) },
          __ovIc(["m7 18 6-6-6-6", "M17 6v12"]),
        ),
        h(
          "button",
          { type: "button", className: "ov-txt" + (S.dormeMin ? " on" : ""), "aria-label": "Parar a leitura sozinha depois de um tempo", onClick: __ovSono },
          S.dormeMin ? `para em ${S.dormeMin} min` : "sem hora de parar",
        ),
      ),
      cfg.aj && (__ovSoPagas() ? __ovSrv.fontes.length : vozes.length) > 1
        ? h(
            "label",
            { className: "ov-voz" },
            "Voz",
            h(
              "select",
              {
                value: S.el ? "@" + S.el : (vozes.find((v) => v.name === cfg.voz) || vozes[0]).name,
                onChange: (e) => {
                  let v = e.target.value,
                    p = S.fila[S.i]?.p ?? 0;
                  v[0] === "@" ? __ovSetCfg({ fonte: v.slice(1) }) : __ovSetCfg({ fonte: "ap", voz: v });
                  S.err = S.aviso = "";
                  S.pedidos = 0;
                  S.au?.pause();
                  __ovMontar(p);
                  S.play ? __ovFalar() : __ovEmit();
                },
              },
              __ovSrv.fontes.map((f) =>
                h(
                  "option",
                  { key: f.id, value: "@" + f.id },
                  f.nome + (__ovEhGg(f) && f.gratis ? ` · ${__ovNumC(f.gratis)} grátis/mês` : " · paga"),
                ),
              ),
              __ovSoPagas() ? null : vozes.map((v) => h("option", { key: v.name, value: v.name }, v.name)),
            ),
          )
        : !S.el && !vozes.length && speechSynthesis.getVoices().length
          ? h("span", { className: "ov-resta" }, "Sem voz em português neste aparelho: pode sair com sotaque.")
          : null,
    );
  }
