  // Lembrete de estudo (módulo 51): o celular avisa nos horários escolhidos, mesmo com o app fechado, e o toque abre
  // direto em 5 minutos de estudo. Quem manda o aviso é o servidor (lembrete/servidor.mjs, chamado pelo Vercel de hora em hora).
  // Por isso o cartão só aparece onde /__config traz `push` (Vercel com sincronização). Não usa IA.
  // Coleção "lembrete":
  //   cfg   { hs: [horas do dia, até 3], tz fuso, ap: { <aparelho>: { sub inscrição do navegador, em } } }
  //   fila  { dia, it: [{ m mapa, p página, r ramo, t nome do ramo, d matéria, q pergunta }] }  as próximas perguntas, na
  //         ordem; refeita quando o app abre e quando um estudo termina. O servidor só anda por ela.
  //   feitos { r: { "<página>-<ramo>": "AAAA-MM-DD" } }  quando cada ramo passou pelo estudo rápido: os mais antigos voltam antes
  // Tela /rapido (?m=&p=&r=): cinco passos de um ramo, em tela cheia, com o cronômetro ligado sozinho.
  var __lbS = { ready: !1, docs: {}, loaded: !1, push: null, sub: null, busy: !1, err: "", ok: "", listeners: new Set() };
  var __lbPad = [8, 12, 19],
    __lbPassos = 5;
  function __lbEmit() {
    __lbS.listeners.forEach((f) => {
      try {
        f();
      } catch {}
    });
  }
  function __lbUse() {
    let [, f] = __rdR.useReducer((x) => x + 1, 0);
    __rdR.useEffect(() => {
      __lbInit();
      __lbS.listeners.add(f);
      return () => {
        __lbS.listeners.delete(f);
      };
    }, []);
  }
  async function __lbMuda(id, fn) {
    return __qdQueue("lb:" + id, async () => {
      let db = await ka("db");
      if (!db) return;
      let r = db.doc("lembrete/" + id),
        v = await r.get(),
        novo = fn(v.exists ? v.data() : {});
      await r.set({ ...novo, up: __qdNow() });
      __lbS.docs[id] = novo;
      __lbEmit();
    });
  }
  function __lbInit() {
    if (__lbS.ready) return;
    __lbS.ready = !0;
    __mpInit();
    __ciInit();
    __crInit();
    (async () => {
      let db = await ka("db");
      if (!db) return;
      let pronto = new Promise((ok) => {
        try {
          db.collection("lembrete")
            .limit(10)
            .onSnapshot(
              (snap) => {
                for (let d of snap.docs) d.exists && (__lbS.docs[d.id] = d.data());
                __lbS.loaded = !0;
                __lbEmit();
                ok();
              },
              () => ok(),
            );
        } catch {
          ok();
        }
      });
      try {
        let c = await (await fetch("/__config")).json();
        __lbS.push = typeof c.push == "string" ? c.push : null;
      } catch {}
      if (__lbPode() && __lbS.push && __lbS.push !== "senha") {
        let reg = await navigator.serviceWorker.ready;
        __lbS.sub = await reg.pushManager.getSubscription().catch(() => null);
      }
      await pronto;
      __lbEmit();
      await __lbConfere().catch(() => {});
      __lbEsperaFila();
    })();
  }
  function __lbPode() {
    return typeof Notification == "function" && "serviceWorker" in navigator && "PushManager" in window;
  }
  function __lbCfg() {
    let c = __lbS.docs.cfg || {},
      hs = Array.isArray(c.hs) ? c.hs.filter((x) => Number.isInteger(x) && x >= 0 && x < 24) : null;
    return { ...c, hs: hs || __lbPad, ap: c.ap && typeof c.ap == "object" ? c.ap : {} };
  }
  function __lbLigado() {
    return !!(__lbS.sub && __lbPode() && Notification.permission === "granted" && __lbCfg().ap[__ovGAparelho()]);
  }
  function __lbBytes(b64) {
    return Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  }
  async function __lbInscreve() {
    let reg = await navigator.serviceWorker.ready,
      chave = __lbBytes(__lbS.push),
      s = await reg.pushManager.getSubscription(),
      k = s?.options?.applicationServerKey;
    // a chave do servidor mudou: a inscrição antiga não serve mais
    if (s && k && String(new Uint8Array(k)) !== String(chave)) {
      await s.unsubscribe().catch(() => {});
      s = null;
    }
    return (__lbS.sub = s || (await reg.pushManager.subscribe({ userVisibleOnly: !0, applicationServerKey: chave })));
  }
  function __lbGuarda(sub) {
    return __lbMuda("cfg", (c) => ({
      ...c,
      hs: Array.isArray(c.hs) ? c.hs : __lbPad,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Cuiaba",
      ap: { ...c.ap, [__ovGAparelho()]: { sub: sub.toJSON(), em: __qdNow() } },
    }));
  }
  // ao abrir o app, com o lembrete já ligado neste aparelho: refaz a inscrição se o navegador ou o servidor a trocou
  async function __lbConfere() {
    let meu = __lbCfg().ap[__ovGAparelho()];
    if (!meu || !__lbPode() || !__lbS.push || __lbS.push === "senha" || Notification.permission !== "granted") return;
    let s = await __lbInscreve();
    s.endpoint !== meu.sub?.endpoint && (await __lbGuarda(s));
    __lbEmit();
  }
  async function __lbLigar() {
    __lbS.busy = !0;
    __lbS.err = __lbS.ok = "";
    __lbEmit();
    try {
      if ((await Notification.requestPermission()) !== "granted") throw { aviso: "O celular está bloqueando os avisos do Audis. Libere em Configurações › Apps › Audis (ou Chrome) › Notificações e toque de novo." };
      await __lbGuarda(await __lbInscreve());
      __lbFila(!0);
      await __lbTeste(!0);
    } catch (e) {
      __lbS.err = e?.aviso || "Não foi possível ligar os avisos agora. Confira a internet e tente de novo.";
    } finally {
      __lbS.busy = !1;
      __lbEmit();
    }
  }
  async function __lbTeste(dentro) {
    __lbS.err = __lbS.ok = "";
    dentro || ((__lbS.busy = !0), __lbEmit());
    try {
      let r = await fetch("/__lembrete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: __lbS.sub.toJSON() }) }),
        o = await r.json().catch(() => ({}));
      r.ok ? (__lbS.ok = "Mandei um aviso de teste. Ele deve chegar em alguns segundos.") : (__lbS.err = o.message || "O aviso de teste não saiu.");
    } catch {
      __lbS.err = "O aviso de teste não saiu. Confira a internet.";
    }
    dentro || ((__lbS.busy = !1), __lbEmit());
  }
  async function __lbDesligar() {
    __lbS.err = __lbS.ok = "";
    let eu = __ovGAparelho();
    await __lbMuda("cfg", (c) => ({ ...c, ap: Object.fromEntries(Object.entries(c.ap || {}).filter(([k]) => k !== eu)) }));
    await __lbS.sub?.unsubscribe().catch(() => {});
    __lbS.sub = null;
    __lbEmit();
  }
  function __lbHora(x) {
    return __lbMuda("cfg", (c) => {
      let hs = Array.isArray(c.hs) ? c.hs : __lbPad;
      hs = hs.includes(x) ? hs.filter((v) => v !== x) : hs.length < 3 ? [...hs, x] : hs;
      return { ...c, hs: hs.sort((a, b) => a - b) };
    });
  }

  // --- as próximas perguntas ---
  // ramos de um mapa que têm lacunas, os que mais caem primeiro
  function __lbRamos(m) {
    return m.pags
      .filter(__mpRead)
      .flatMap((p) => p.ramos.filter((b) => (b.itens || []).some((i) => __mpParts(i.x).some((y) => y.g))).map((b) => ({ m, p, b, n: +p.inc?.r?.[b.id]?.n || 0 })))
      .sort((x, y) => y.n - x.n);
  }
  function __lbPergunta(x) {
    let furada = !1;
    return __mpParts(x)
      .map((y) => (y.g ? (furada ? y.g : ((furada = !0), "____")) : y.t))
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  }
  // a fila: assuntos de hoje e atrasados, os dos próximos dias e os já estudados; um ramo de cada assunto por volta
  function __lbMonta() {
    let ed = __ciEd(),
      an = __ciAn(),
      hoje = __crISO(new Date()),
      doc = __crVirar(ed, an, __crDoc(), hoje),
      P = __crPlano(ed, an, doc, hoje),
      aberto = (i) => !i.ok,
      ass = [
        ...(P.fixo?.it || P.dias.find((x) => x.d === hoje)?.it || []).filter(aberto),
        ...P.pend.filter(aberto),
        ...P.dias.filter((x) => x.d > hoje).slice(0, 7).flatMap((x) => x.it || []),
      ].map((i) => i.a),
      feitos = __lbS.docs.feitos?.r || {},
      // só assunto que tem mapa com lacunas
      mapas = [...new Set([...ass, ...__crHist(P, doc, an).map((x) => x.o.a.id)])].map(__ciMapaDe).filter(Boolean),
      todos = [...new Set([...mapas, ...(mapas.length < 4 ? __mpList() : [])])].map(__lbRamos).filter((L) => L.length),
      fila = [];
    for (let k = 0; fila.length < 60 && todos.some((L) => L[k]); k++) for (let L of todos) L[k] && fila.push(L[k]);
    let quando = (x) => feitos[x.p.id + "-" + x.b.id] || "";
    return fila
      .map((x, i) => ({ ...x, i }))
      .sort((x, y) => (quando(x) < quando(y) ? -1 : quando(x) > quando(y) ? 1 : x.i - y.i))
      .slice(0, 30);
  }
  function __lbFila(forca) {
    if (!__mpStore.loaded || !__ciStore.loaded || !__crS.loaded) return;
    if (!forca && !Object.keys(__lbCfg().ap).length) return;
    let it = __lbMonta().map(({ m, p, b }) => {
        let passo = __lbPassosDe(m, p, b)[0];
        return { m: m.id, p: p.id, r: b.id, t: String(b.t || m.nome).slice(0, 80), d: String(m.disc || "").slice(0, 60), q: __lbPergunta(passo.x).slice(0, 220) };
      }),
      dia = __crISO(new Date()),
      a = __lbS.docs.fila;
    // igual à que já está guardada: não gasta uma sincronização
    if (a && a.dia === dia && JSON.stringify(a.it) === JSON.stringify(it)) return;
    return __lbMuda("fila", () => ({ dia, it }));
  }
  function __lbEsperaFila(n = 0) {
    __mpStore.loaded && __ciStore.loaded && __crS.loaded ? __lbFila() : n < 60 && setTimeout(() => __lbEsperaFila(n + 1), 500);
  }

  // --- cartão no Cronograma ---
  function __LBCartao() {
    __lbUse();
    let h = __rdR.createElement,
      [aj, setAj] = __rdR.useState(!1),
      ligado = __lbLigado(),
      { hs } = __lbCfg(),
      ir = h(re, { className: "qd-btn" + (ligado || !__lbS.push ? " pri" : ""), href: "/rapido" }, "Estudar 5 minutos"),
      aviso = __lbS.err ? h("p", { className: "lb-err", role: "alert" }, __lbS.err) : __lbS.ok ? h("p", { className: "meta", role: "status" }, __lbS.ok) : null,
      lista = hs.map((x) => x + "h").join(", ").replace(/, ([^,]*)$/, " e $1");
    if (!__lbS.push) return h("section", { className: "lb" }, h("div", { className: "lb-t" }, h("b", null, "Só tem 5 minutos?"), h("span", { className: "meta" }, "Cinco passos de um assunto do seu plano.")), h("div", { className: "mm-btns" }, ir));
    let horas = h(
      "div",
      { className: "lb-hs", role: "group", "aria-label": "Horários do lembrete" },
      Array.from({ length: 18 }, (_, i) => i + 5).map((x) =>
        h("button", { key: x, type: "button", className: hs.includes(x) ? "on" : "", "aria-pressed": hs.includes(x), disabled: !hs.includes(x) && hs.length > 2, onClick: () => __lbHora(x) }, x + "h"),
      ),
    );
    return h(
      "section",
      { className: "lb" },
      h(
        "div",
        { className: "lb-t" },
        h("b", null, ligado ? (hs.length ? "Lembretes às " + lista : "Nenhum horário escolhido") : "Quer que o celular lembre você de estudar?"),
        h(
          "span",
          { className: "meta" },
          ligado
            ? "Só avisa se você ainda não estudou naquele período. O aviso pode chegar até o fim da hora."
            : `Um aviso com uma pergunta do seu plano${lista ? ", às " + lista : ""}. O toque abre 5 minutos de estudo.`,
        ),
      ),
      __lbS.push === "senha"
        ? h("p", { className: "meta" }, "Para ligar, digite antes a senha em ", h("a", { className: "text-link", href: "dados.html#ia" }, "Dados neste aparelho"), ".")
        : !__lbPode()
          ? h("p", { className: "meta" }, "Este navegador não recebe avisos. No Android, abra o Audis pelo Chrome ou pelo app instalado.")
          : null,
      aj ? h(__rdR.Fragment, null, h("p", { className: "meta" }, "Até três por dia:"), horas) : null,
      aviso,
      h(
        "div",
        { className: "mm-btns" },
        ligado || __lbS.push === "senha" || !__lbPode()
          ? null
          : h("button", { type: "button", className: "qd-btn pri", disabled: __lbS.busy || !__lbS.loaded, onClick: __lbLigar }, __lbS.busy ? "Ligando…" : "Ligar neste aparelho"),
        ir,
        __lbPode() && __lbS.push !== "senha" ? h("button", { type: "button", className: "qd-btn", "aria-expanded": aj, onClick: () => setAj(!aj) }, aj ? "Fechar" : "Horários") : null,
        aj && ligado ? h("button", { type: "button", className: "qd-btn", disabled: __lbS.busy, onClick: () => __lbTeste() }, "Mandar um teste") : null,
        aj && ligado ? h("button", { type: "button", className: "qd-btn", onClick: __lbDesligar }, "Desligar neste aparelho") : null,
      ),
    );
  }

  // --- estudo de 5 minutos ---
  // os passos: a pergunta do aviso, a explicação do ramo e mais lacunas dele; se faltar, dos ramos seguintes da página
  function __lbPassosDe(m, p, b) {
    let lac = (r) => {
        let st = p.mst || {},
          L = (r.itens || []).flatMap((i) => {
            let gi = 0;
            return __mpParts(i.x).flatMap((y) => (y.g ? [{ tp: "g", r, x: i.x, gi, key: i.id + "|" + gi++, g: y.g }] : []));
          });
        // uma lacuna de cada afirmação antes de repetir a afirmação; as já lembradas ficam para depois.
        // a pergunta do aviso (__lbPergunta) fura a primeira lacuna, que é sempre a que vem antes aqui
        return L.map((x, i) => ({ x, n: x.gi * 2 + (st[x.key] === "y" ? 1 : 0), i }))
          .sort((u, v) => u.n - v.n || u.i - v.i)
          .map((o) => o.x);
      },
      exp = (r) => {
        let e = p.exp?.bl?.find((o) => o.rid === r.id);
        return e && (e.x || e.e) ? [{ tp: "x", r, x: e.x || "", e: e.e || "" }] : [];
      },
      k = p.ramos.indexOf(b),
      out = [];
    for (let r of [...p.ramos.slice(k), ...p.ramos.slice(0, k)]) {
      let L = lac(r);
      if (!L.length) continue;
      out.push(L[0], ...exp(r), ...L.slice(1));
      if (out.length >= __lbPassos) break;
    }
    return out.slice(0, __lbPassos);
  }
  function __LBRapido() {
    __lbUse();
    __mpUse();
    __ciUse();
    __crUse();
    let h = __rdR.createElement,
      q = Yr(),
      [alvo, setAlvo] = __rdR.useState(null),
      pedido = [q.get("m"), q.get("p"), q.get("r")].join("|"),
      pronto = __mpStore.loaded && __ciStore.loaded && __crS.loaded && __lbS.loaded,
      dlg = __rdR.useRef(null);
    // os passos são escolhidos uma vez: marcar uma resposta não troca o que está na tela
    let escolher = (fora) => {
      let m = fora ? null : __mpStore.items[q.get("m")],
        p = m?.pags?.find((x) => x.id === q.get("p")),
        b = p?.ramos?.find((x) => x.id === q.get("r")),
        x = b && __lbPassosDe(m, p, b).length ? { m, p, b } : __lbMonta().find((y) => !fora || y.b.id !== fora.b.id || y.p.id !== fora.p.id);
      return setAlvo(x ? { m: x.m, p: x.p, b: x.b, L: __lbPassosDe(x.m, x.p, x.b), pedido, n: Date.now() } : { vazio: !0, pedido });
    };
    __rdR.useEffect(() => {
      pronto && alvo?.pedido !== pedido && escolher();
    }, [pronto, pedido]);
    __rdR.useEffect(() => {
      let d = dlg.current;
      d.open || d.showModal();
      return () => {
        d.open && d.close();
      };
    }, []);
    let sair = () => mh("/cronograma", !0);
    return h(
      "dialog",
      {
        ref: dlg,
        className: "lb-d",
        "aria-label": "Estudo de 5 minutos",
        onCancel: (e) => {
          e.preventDefault();
          sair();
        },
      },
      !alvo
        ? h("p", { className: "lb-vazio meta", role: "status" }, "Abrindo seu estudo…")
        : alvo.vazio
          ? h(
              "div",
              { className: "lb-vazio" },
              h("h1", null, "Falta um mapa para estudar aqui"),
              h("p", null, "O estudo rápido usa os mapas que o Claude já leu. Abra um mapa e peça a leitura de uma página."),
              h("div", { className: "lb-pe" }, h(re, { className: "qd-btn pri", href: "/mapas" }, "Abrir os Mapas"), h("button", { type: "button", className: "qd-btn", onClick: sair }, "Fechar")),
            )
          : h(__LBSessao, { key: alvo.n, alvo, sair, mais: () => escolher(alvo) }),
    );
  }
  function __LBSessao({ alvo, sair, mais }) {
    let h = __rdR.createElement,
      { m, p, b, L } = alvo,
      [i, setI] = __rdR.useState(0),
      [aberta, setAberta] = __rdR.useState(!1),
      fim = i >= L.length,
      s = L[i];
    // o cronômetro liga sozinho no tópico e para no fim; se já estava ligado antes, continua como estava
    __rdR.useEffect(() => {
      __tpInit();
      let t = __tpTimer(),
        a = __tpDoMapa(m);
      if (!a || t?.on) return;
      __tpLigar(a);
      // ele ligou sozinho, então também não fica correndo com o app fora da tela
      let meu = () => __tpTimer()?.on && __tpTimer().s.k === a.k,
        vis = () => (document.visibilityState === "hidden" ? meu() && __tpPausar() : __tpTimer()?.on || __tpLigar(a)),
        sai = () => meu() && __tpPausar();
      document.addEventListener("visibilitychange", vis);
      window.addEventListener("pagehide", sai);
      return () => {
        document.removeEventListener("visibilitychange", vis);
        window.removeEventListener("pagehide", sai);
        let u = __tpTimer();
        u?.on && u.s.k === a.k && __tpConcluir();
      };
    }, []);
    __rdR.useEffect(() => {
      if (!fim) return;
      let hoje = __crISO(new Date()),
        vistos = [...new Set(L.map((x) => x.r.id))];
      __lbMuda("feitos", (d) => ({ r: { ...d.r, ...Object.fromEntries(vistos.map((r) => [p.id + "-" + r, hoje])) } })).then(() => __lbFila());
    }, [fim]);
    let segue = () => {
        setAberta(!1);
        setI(i + 1);
      },
      marca = (v) => {
        __mpUpdPage(m.id, p.id, (x) => ({ ...x, mst: { ...x.mst, [s.key]: v } }));
        segue();
      },
      bt = (txt, fn, pri) => h("button", { type: "button", className: "qd-btn" + (pri ? " pri" : ""), onClick: fn }, txt),
      topo = h(
        __rdR.Fragment,
        null,
        h("div", { className: "lb-topo" }, h("span", null, m.disc || m.nome), h("span", null, `${Math.min(i + 1, L.length)} de ${L.length}`), h("button", { type: "button", className: "text-link", onClick: sair }, "Fechar")),
        h("span", { className: "mp-bar" }, h("i", { style: { width: (i / L.length) * 100 + "%" } })),
      );
    if (fim)
      return h(
        "div",
        { className: "lb-s" },
        topo,
        h("div", { className: "lb-c lb-fim" }, h("h1", null, "Pronto, por agora está feito."), h("p", null, `Você passou por "${b.t}", de ${m.nome}. O tempo fica guardado no tópico.`)),
        h("div", { className: "lb-pe" }, bt("Mais 5 minutos", mais, !0), bt("Parar por aqui", sair)),
      );
    let n = 0;
    return h(
      "div",
      { className: "lb-s" },
      topo,
      h(
        "div",
        { className: "lb-c", key: i },
        h("h1", null, s.r.t),
        s.tp === "x"
          ? h(__rdR.Fragment, null, s.x ? h("p", null, s.x) : null, s.e ? h("div", { className: "lb-ex" }, h("span", { className: "small-label" }, "EXEMPLO"), h("p", null, s.e)) : null)
          : h(
              "p",
              { className: "lb-q" },
              __mpParts(s.x).map((y, k) => {
                if (!y.g) return y.t;
                let eu = n++ === s.gi;
                return !eu ? y.g : aberta ? h("mark", { key: k }, y.g) : h("span", { key: k, className: "lb-lac", role: "img", "aria-label": "lacuna" });
              }),
            ),
      ),
      h(
        "div",
        { className: "lb-pe" },
        s.tp === "x"
          ? bt("Continuar", segue, !0)
          : aberta
            ? h(__rdR.Fragment, null, bt("Lembrei", () => marca("y"), !0), bt("Não lembrei", () => marca("n")))
            : bt("Ver a resposta", () => setAberta(!0), !0),
      ),
    );
  }
  // com o lembrete ligado, a fila de perguntas é refeita a cada abertura do app, em qualquer tela
  setTimeout(__lbInit, 3e3);
