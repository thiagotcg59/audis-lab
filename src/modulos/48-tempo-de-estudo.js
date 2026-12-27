  // Tempo de estudo (módulo 48): cronômetro por tópico e o quadro "Tempo de estudo" da tela Desempenho.
  // A barra __TPBarra fica na moldura do app (rO), logo abaixo do topo, em toda tela que tem um tópico aberto:
  // página do assunto, PDF, mapa, teoria, Material, Professor, Erros e Flashcards (__tpTopico diz qual é o tópico).
  // O aluno liga uma vez. Com o cronômetro ligado, abrir outro tópico passa a contar o tempo nele; numa tela sem tópico
  // (Hoje, Edital…) o tempo continua no último. Conta tempo de relógio, também com o app em segundo plano (TEC, papel).
  // Uma hora sem mexer no app nem ouvir áudio para o cronômetro, e na volta o aluno diz se esse tempo conta.
  //
  // Coleção "estudo", um documento por aparelho e mês, "<aparelho>-<AAAA-MM>":
  //   { s: { <id da sessão>: { k tópico, n nome, d matéria, dia "AAAA-MM-DD", ini, f (início e fim, em ms), seg segundos, c 1 se concluída } },
  //     x: { <id de sessão excluída, deste ou de outro aparelho>: 1 }, up }
  // Cada aparelho só grava nos seus documentos, então dois aparelhos nunca disputam o mesmo. O tempo de uma sessão só cresce
  // e uma exclusão não volta: para juntar duas cópias vale o maior tempo de cada sessão e a soma das exclusões.
  // k: "a:<assunto do edital>", "m:<mapa sem assunto>", "s:<seção do Material>", "t:<subtema do Material>" ou "q:<matéria|tópico>".
  // No aparelho: audis:tp-dados (os documentos deste aparelho, dos 2 últimos meses) e audis:tp-timer (o cronômetro):
  //   { on, s sessão em curso, ult até quando já contou, mexeu última vez que o aluno mexeu, segM tempo da sessão naquele momento,
  //     grav última gravação no banco, fora { ini, fim } tempo parado à espera de resposta }
  // O cronômetro é lido e gravado no localStorage a cada segundo: duas abas abertas dividem o mesmo, sem contar em dobro.
  var __tpS = { docs: {}, meus: {}, ready: !1, listeners: new Set(), mexeu: 0, cand: null, foco: null, tela: null, salvo: null, ver: 0, memo: null, hash: "" };
  var __tpLSK = "audis:tp-dados",
    __tpTK = "audis:tp-timer",
    __tpLimite = 36e5, // sem mexer por mais que isto, para e pergunta
    __tpJunto = 6e5, // voltar ao mesmo tópico em até 10 min continua a mesma sessão
    __tpGravaCada = 3e5;
  function __tpEmit() {
    __tpS.listeners.forEach((f) => {
      try {
        f();
      } catch {}
    });
  }
  function __tpUse() {
    let [, f] = __rdR.useReducer((x) => x + 1, 0);
    __rdR.useEffect(() => {
      __tpInit();
      __tpS.listeners.add(f);
      return () => {
        __tpS.listeners.delete(f);
      };
    }, []);
  }
  function __tpTimer() {
    try {
      let t = JSON.parse(__rdLS(__tpTK, "null"));
      return t && typeof t == "object" && t.s?.id && t.s.k ? t : null;
    } catch {
      return null;
    }
  }
  function __tpSetTimer(t) {
    t ? __rdSS(__tpTK, JSON.stringify(t)) : localStorage.removeItem(__tpTK);
  }
  function __tpJunta(a, b) {
    let s = { ...a?.s };
    for (let [id, v] of Object.entries(b?.s || {})) v && v.k && typeof v.seg == "number" && (!s[id] || v.seg >= s[id].seg) && (s[id] = v);
    return { s, x: { ...a?.x, ...b?.x } };
  }
  function __tpLeMeus() {
    try {
      let v = JSON.parse(__rdLS(__tpLSK, "null"));
      __tpS.meus = v && typeof v == "object" ? v : {};
    } catch {
      __tpS.meus = {};
    }
    __tpS.ver++;
  }
  function __tpInit() {
    if (__tpS.ready) return;
    __tpS.ready = !0;
    __tpLeMeus();
    __tpTick(); // antes de contar a abertura do app como "mexeu": o tempo com ele fechado passa pela regra de uma hora
    __tpS.mexeu = Date.now();
    let mexeu = () => {
      __tpS.mexeu = Date.now();
    };
    for (let e of ["pointerdown", "pointermove", "keydown", "wheel", "touchmove"]) window.addEventListener(e, mexeu, { passive: !0, capture: !0 });
    window.addEventListener("storage", (e) => {
      e.key === __tpLSK && (__tpLeMeus(), __tpEmit());
      e.key === __tpTK && __tpEmit();
    });
    // ao sair do app, guarda o que já foi contado
    document.addEventListener("visibilitychange", () => {
      __tpTick();
      let t = __tpTimer();
      document.visibilityState === "hidden" && t?.on && __tpGrava(t.s);
    });
    let volta = 0;
    setInterval(() => {
      let t = __tpTimer();
      __tpTick();
      // o Material muda de tópico sem avisar o roteador: por isso a barra também olha o endereço, e a cada 3 s o resto
      (t || ++volta % 3 === 0 || __tpS.hash !== location.hash || __tpS.cand) && ((__tpS.hash = location.hash), __tpEmit());
    }, 1e3);
    (async () => {
      let db = await ka("db");
      if (!db) return;
      try {
        db.collection("estudo")
          .limit(1e3)
          .onSnapshot(
            (snap) => {
              let m = {};
              for (let d of snap.docs) d.exists && d.data()?.s && (m[d.id] = d.data());
              __tpS.docs = m;
              __tpS.ver++;
              __tpEmit();
            },
            () => {},
          );
      } catch {}
    })();
  }
  // guarda uma sessão (e, se houver, a exclusão de outra) no documento do mês deste aparelho
  function __tpGrava(s, fora) {
    __tpLeMeus();
    let id = __ovGAparelho() + "-" + (s?.dia || ot(new Date())).slice(0, 7),
      novo = __tpJunta(__tpS.meus[id], { s: s && s.seg >= 1 ? { [s.id]: { ...s, seg: Math.round(s.seg) } } : {}, x: fora ? { [fora]: 1 } : {} });
    __tpS.meus = Object.fromEntries(
      Object.entries({ ...__tpS.meus, [id]: novo })
        .sort((a, b) => (a[0].slice(-7) < b[0].slice(-7) ? 1 : -1))
        .slice(0, 2),
    );
    __tpS.ver++;
    __rdSS(__tpLSK, JSON.stringify(__tpS.meus));
    __qdQueue("tp:" + id, async () => {
      try {
        let db = await ka("db");
        if (!db) return;
        let r = db.doc("estudo/" + id),
          v = await r.get();
        await r.set({ ...__tpJunta(v.exists ? v.data() : null, __tpS.meus[id] || novo), up: __qdNow() });
      } catch {} // fica no aparelho e vai na próxima gravação
    });
  }
  // todas as sessões guardadas, de todos os aparelhos, com a que está em curso
  function __tpSessoes() {
    if (__tpS.memo?.ver !== __tpS.ver) {
      let j = { s: {}, x: {} };
      for (let d of [...Object.values(__tpS.docs), ...Object.values(__tpS.meus)]) {
        Object.assign(j.x, d.x);
        for (let [id, v] of Object.entries(d.s || {})) v && v.k && typeof v.seg == "number" && (!j.s[id] || v.seg >= j.s[id].seg) && (j.s[id] = { ...v, id });
      }
      for (let id in j.x) delete j.s[id];
      __tpS.memo = { ver: __tpS.ver, s: j.s, x: j.x };
    }
    let t = __tpTimer(),
      m = __tpS.memo;
    return Object.values(t && !m.x[t.s.id] ? { ...m.s, [t.s.id]: t.s } : m.s);
  }
  // sessão para um tópico: continua a que acabou de ficar para trás, ou começa outra
  function __tpSessao(a, now) {
    let dia = ot(new Date(now)),
      u = __tpSessoes()
        .filter((s) => s.k === a.k && s.dia === dia && !s.c && now - s.f < __tpJunto)
        .sort((x, y) => y.f - x.f)[0];
    // só continua uma sessão deste aparelho: a de outro fica no documento dele
    if (u && __tpS.meus[__ovGAparelho() + "-" + dia.slice(0, 7)]?.s?.[u.id]) return { ...u };
    return { id: now.toString(36) + Math.random().toString(36).slice(2, 6), k: a.k, n: a.n.slice(0, 140), d: a.d.slice(0, 90), dia, ini: now, f: now, seg: 0 };
  }
  function __tpTick() {
    let t = __tpTimer();
    if (!t || !t.on) return;
    let now = Date.now(),
      { mexeu } = __tpS;
    __ovS.tToca && (mexeu = now);
    // mais de uma hora parado: volta ao tempo de quando o aluno mexeu pela última vez e espera a resposta dele
    if (now - t.mexeu > __tpLimite) {
      t.s = { ...t.s, seg: t.segM, f: t.mexeu };
      t.on = !1;
      t.fora = { ini: t.mexeu, fim: now };
      __tpSetTimer(t);
      __tpGrava(t.s);
      return;
    }
    let dt = (now - t.ult) / 1e3;
    dt > 0 && ((t.s.seg = Math.round((t.s.seg + dt) * 10) / 10), (t.s.f = now));
    // só volta atrás se o relógio do aparelho foi mesmo atrasado; por pouco, espera ele alcançar, para não contar o trecho de novo
    (dt > 0 || dt < -300) && (t.ult = now);
    if (mexeu > t.mexeu) {
      t.mexeu = mexeu;
      t.segM = t.s.seg;
      // passou da meia-noite: o dia novo tem a sua sessão
      if (ot(new Date(now)) !== t.s.dia) {
        __tpGrava(t.s);
        t.s = __tpSessao(t.s, now);
        t.segM = t.s.seg;
      }
    }
    if (now - t.grav > __tpGravaCada) {
      t.grav = now;
      __tpGrava(t.s);
    }
    __tpSetTimer(t);
  }
  function __tpLigar(a) {
    let now = Date.now(),
      t = __tpTimer(),
      s = t && t.s.k === a.k && t.s.dia === ot(new Date(now)) ? t.s : __tpSessao(a, now);
    __tpS.salvo = null;
    __tpSetTimer({ on: !0, s: { ...s, f: now }, ult: now, mexeu: now, segM: s.seg, grav: now });
    __tpEmit();
  }
  function __tpPausar() {
    __tpTick();
    let t = __tpTimer();
    if (!t) return;
    t.on = !1;
    __tpSetTimer(t);
    __tpGrava(t.s);
    __tpEmit();
  }
  function __tpConcluir() {
    __tpTick();
    let t = __tpTimer();
    if (!t) return;
    let s = { ...t.s, c: 1 };
    __tpSetTimer(null);
    __tpGrava(s);
    __tpS.salvo = { s, at: Date.now() };
    setTimeout(__tpEmit, 8200);
    __tpEmit();
  }
  // resposta sobre o tempo parado: conta tudo e segue, ou descarta e fica em pausa
  function __tpFora(conta) {
    let t = __tpTimer();
    if (!t?.fora) return;
    let now = Date.now();
    conta && (t.s = { ...t.s, seg: t.s.seg + (t.fora.fim - t.fora.ini) / 1e3, f: now });
    __tpSetTimer({ ...t, on: conta, fora: void 0, ult: now, mexeu: now, segM: t.s.seg, grav: now });
    __tpGrava(t.s);
    __tpEmit();
  }
  // a tela mostra o tópico `a`: com o cronômetro ligado, o tempo passa para ele. Espera 3 s com o mesmo tópico,
  // para não trocar enquanto a tela ainda carrega, e só a aba que está na frente manda.
  function __tpTela(a) {
    let t = __tpTimer();
    if (!a || !t?.on || t.s.k === a.k || document.visibilityState !== "visible" || !document.hasFocus()) {
      __tpS.cand = null;
      return;
    }
    if (__tpS.cand?.k !== a.k) {
      __tpS.cand = { k: a.k, at: Date.now() };
      return;
    }
    if (Date.now() - __tpS.cand.at < 3e3) return;
    __tpS.cand = null;
    __tpTick();
    t = __tpTimer();
    if (!t?.on) return;
    let now = Date.now();
    __tpGrava(t.s);
    let s = __tpSessao(a, now);
    __tpSetTimer({ ...t, s, ult: now, mexeu: now, segM: s.seg, grav: now });
    __tpEmit();
  }
  // Flashcards e treino do Raio-X: o card ou a questão na tela diz o tópico
  function __tpUseFoco(f) {
    let k = JSON.stringify(f);
    __rdR.useEffect(() => {
      let eu = (__tpS.foco = f);
      __tpEmit();
      return () => {
        __tpS.foco === eu && (__tpS.foco = null);
      };
    }, [k]);
  }

  // --- qual é o tópico da tela ---
  function __tpDoAssunto(aid) {
    let d = __ciEd().discs.find((x) => x.as.some((a) => a.id === aid)),
      a = d?.as.find((x) => x.id === aid);
    return a ? { k: "a:" + aid, n: __edNome(a.t), d: d.n } : null;
  }
  function __tpDoMapa(m) {
    if (!m) return null;
    return (m.ci && __tpDoAssunto(m.ci)) || { k: "m:" + m.id, n: m.nome || "Mapa mental", d: m.disc || "Sem disciplina" };
  }
  // seções do Material: se todas estão ligadas (pelos ramos do mapa ou pela teoria) a um só assunto do edital, é ele
  function __tpDasSecoes(state, ids, senao) {
    let { nodes } = __mpIdx(state),
      achou = new Set();
    for (let m of Object.values(__mpStore.items)) {
      if (!m?.ci || !Array.isArray(m.pags)) continue;
      let chaves = [...__mpAllRamos(m).flatMap((r) => r.b.subs || []), ...(__teStore.items[m.id]?.caps || []).flatMap((c) => c.auto || [])],
        tem = new Set(chaves.flatMap((k) => (nodes.get(k)?.secs || []).map((s) => s.id)));
      ids.every((id) => tem.has(id)) && achou.add(m.ci);
    }
    return (achou.size === 1 && __tpDoAssunto([...achou][0])) || senao;
  }
  function __tpDaSecao(state, sid) {
    let s = state.material.find((x) => x.id === sid && !x.deletedAt);
    return s ? __tpDasSecoes(state, [sid], { k: "s:" + sid, n: s.title || s.topic, d: s.subject || "Sem disciplina" }) : null;
  }
  function __tpDaQuestao(state, qid) {
    let q = state.questions.find((x) => x.id === qid) || state.errors.find((e) => e.questionId === qid)?.questionSnapshot;
    if (!q) return null;
    let d = q.subject || "Sem disciplina",
      n = q.topic || "Sem tópico";
    return (q.sectionId && __tpDaSecao(state, q.sectionId)) || { k: "q:" + Z(d) + "|" + Z(n), n, d };
  }
  function __tpTopico(state) {
    let [rota, busca] = location.hash.replace(/^#/, "").split("?"),
      p = new URLSearchParams(busca || "");
    rota = rota.replace(/\/$/, "");
    if (rota === "/assunto" || rota === "/pdf") return __tpDoAssunto(p.get("a") || "");
    if (rota === "/mapas" || rota === "/teoria") return __tpDoMapa(__mpStore.items[p.get("m") || ""]);
    if (rota === "/material") {
      if (p.get("trilha") === "1") return null;
      let sub = p.get("subtema"),
        no = sub ? __mpIdx(state).nodes.get(__sbDec(sub)) : null;
      if (no)
        return __tpDasSecoes(
          state,
          no.secs.map((s) => s.id),
          { k: "t:" + sub, n: no.label, d: no.path[0] || "Sem disciplina" },
        );
      return __tpDaSecao(state, p.get("topico") || __rdLS("magis:material-last-section", ""));
    }
    let f = __tpS.foco;
    if (f) return (f.sid && __tpDaSecao(state, f.sid)) || (f.q && __tpDaQuestao(state, f.q)) || null;
    if (rota === "/professor" || (rota === "/erros" && p.get("aba") !== "raiox")) return state.currentQuestionId ? __tpDaQuestao(state, state.currentQuestionId) : null;
    return null;
  }
  // nome e matéria de hoje (o edital pode ter mudado) e o endereço do tópico de uma sessão
  function __tpNome(s) {
    let a = s.k.startsWith("a:") ? __tpDoAssunto(s.k.slice(2)) : null;
    return a || { k: s.k, n: s.n || "Tópico", d: s.d || "Sem disciplina" };
  }
  function __tpHref(k) {
    let v = encodeURIComponent(k.slice(2));
    return { a: "/assunto?a=" + v, m: "/mapas?m=" + v, s: "/material?topico=" + v, t: "/material?subtema=" + v }[k[0]] || null;
  }
  function __tpRelogio(seg) {
    let s = Math.floor(seg),
      d = (n) => String(n).padStart(2, "0");
    return (s >= 3600 ? Math.floor(s / 3600) + ":" : "") + d(Math.floor(s / 60) % 60) + ":" + d(s % 60);
  }

  // --- a barra do cronômetro ---
  function __TPBarra() {
    __tpUse();
    __ciUse();
    __teUse();
    let h = __rdR.createElement,
      { state } = W(),
      ref = __rdR.useRef(null),
      memo = __rdR.useRef({}),
      now = Date.now(),
      c = memo.current;
    // o tópico da tela é refeito quando algo muda ou a cada 3 s, não a cada segundo do relógio
    if (c.h !== location.hash || c.s !== state || c.f !== __tpS.foco || c.m !== __mpStore.items || now - c.at > 3e3)
      memo.current = c = { h: location.hash, s: state, f: __tpS.foco, m: __mpStore.items, at: now, a: __tpTopico(state) };
    let a = c.a,
      t = __tpTimer(),
      salvo = __tpS.salvo && now - __tpS.salvo.at < 8e3 ? __tpS.salvo.s : null,
      meu = t && (t.on || t.fora || (t.s.dia === ot(new Date()) && (!a || a.k === t.s.k))) ? t : null, // em pausa, só no mesmo dia, no próprio tópico ou onde não há outro
      alvo = meu ? __tpNome(meu.s) : a,
      mostra = !!(alvo || salvo);
    __rdR.useEffect(() => {
      __tpTela(a);
    });
    // a barra fica presa no topo; no celular, logo abaixo do menu. --tp-b diz onde ela termina, para o que também se prende no topo
    __rdR.useEffect(() => {
      let raiz = document.documentElement,
        el = ref.current;
      if (!mostra || !el) return;
      let mede = () => {
        let menu = document.querySelector(".sidebar"),
          topo = menu && window.matchMedia("(max-width: 700px)").matches ? menu.offsetHeight : 0;
        raiz.style.setProperty("--tp-t", topo + "px");
        raiz.style.setProperty("--tp-b", topo + el.offsetHeight + "px");
      };
      mede();
      let ro = typeof ResizeObserver == "function" ? new ResizeObserver(mede) : null;
      ro?.observe(el);
      window.addEventListener("resize", mede);
      return () => {
        ro?.disconnect();
        window.removeEventListener("resize", mede);
        raiz.style.removeProperty("--tp-t");
        raiz.style.removeProperty("--tp-b");
      };
    }, [mostra]);
    if (!mostra) return null;
    let btn = (txt, fn, pri) => h("button", { type: "button", className: "qd-btn" + (pri ? " pri" : ""), onClick: fn }, txt);
    if (meu?.fora) {
      let seg = (meu.fora.fim - meu.fora.ini) / 1e3;
      return h(
        "section",
        { className: "tp-b fora", ref, "aria-label": "Cronômetro de estudo" },
        h(
          "p",
          { className: "tp-txt", role: "status" },
          h("b", null, "O cronômetro parou."),
          ` Você ficou ${__ovTMin(seg)} sem mexer no app em "${alvo.n}". Estava estudando?`,
        ),
        h("div", { className: "tp-acoes" }, btn("Sim, contar", () => __tpFora(!0), !0), btn("Não contar", () => __tpFora(!1))),
      );
    }
    if (salvo && !meu)
      return h(
        "section",
        { className: "tp-b", ref, "aria-label": "Cronômetro de estudo" },
        h("p", { className: "tp-txt", role: "status" }, h("b", null, "Estudo salvo: " + __ovTMin(salvo.seg)), " em " + __tpNome(salvo).n),
        h("div", { className: "tp-acoes" }, a ? btn("Iniciar", () => __tpLigar(a), !0) : null, h(re, { className: "text-link", href: "/desempenho" }, "Ver tempo")),
      );
    let hoje = ot(new Date()),
      dele = __tpSessoes().filter((s) => s.k === alvo.k),
      soma = (L) => L.reduce((x, s) => x + s.seg, 0),
      href = __tpHref(alvo.k);
    return h(
      "section",
      { className: "tp-b" + (meu?.on ? " on" : ""), ref, "aria-label": "Cronômetro de estudo" },
      h("span", { className: "tp-rel", role: "timer" }, h("i", { "aria-hidden": !0 }), __tpRelogio(meu ? meu.s.seg : 0)),
      h(
        "div",
        { className: "tp-txt" },
        href && a?.k !== alvo.k ? h(re, { href }, alvo.n) : h("b", { title: alvo.n }, alvo.n),
        h(
          "small",
          null,
          meu && !meu.on ? "Em pausa · " : "",
          "hoje ",
          __ovTMin(soma(dele.filter((s) => s.dia === hoje))),
          " · total ",
          __ovTMin(soma(dele)),
        ),
      ),
      h(
        "div",
        { className: "tp-acoes" },
        meu?.on ? btn("Pausar", __tpPausar) : btn(meu ? "Continuar" : "Iniciar", () => __tpLigar(alvo), !0),
        meu ? btn("Concluir", __tpConcluir) : null,
      ),
    );
  }

  // --- tela Desempenho ---
  // soma as sessões por matéria e, dentro dela, por tópico
  function __tpPorMateria(L) {
    let ms = new Map();
    for (let s of L) {
      let a = __tpNome(s),
        mk = Z(a.d),
        m = ms.get(mk) || ms.set(mk, { k: mk, n: a.d, seg: 0, tops: new Map() }).get(mk),
        t = m.tops.get(s.k) || m.tops.set(s.k, { k: s.k, n: a.n, seg: 0, vezes: 0, dia: "" }).get(s.k);
      m.seg += s.seg;
      t.seg += s.seg;
      s.seg >= 60 && t.vezes++;
      s.dia > t.dia && (t.dia = s.dia);
    }
    let ord = (x) => [...x.values()].sort((a, b) => b.seg - a.seg || a.n.localeCompare(b.n, "pt-BR"));
    return ord(ms).map((m) => ({ ...m, tops: ord(m.tops) }));
  }
  function __TPTempo() {
    __tpUse();
    __ciUse();
    let h = __rdR.createElement,
      [n, setN] = __rdR.useState(() => {
        let v = Number(__rdLS("audis:tp-per", "7"));
        return [7, 30, 90, 0].includes(v) ? v : 7;
      }),
      [sel, setSel] = __rdR.useState(-1),
      [aberta, setAberta] = __rdR.useState({}),
      sem = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"],
      meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
      todas = __tpSessoes().filter((s) => s.seg >= 1),
      hoje = ot(new Date()),
      atras = (i) => {
        let d = new Date();
        d.setHours(12);
        d.setDate(d.getDate() - i);
        return d;
      },
      desde = n ? ot(atras(n - 1)) : "",
      L = todas.filter((s) => s.dia >= desde),
      soma = (x) => x.reduce((v, s) => v + s.seg, 0),
      porDia = new Map();
    for (let s of L) porDia.set(s.dia, (porDia.get(s.dia) || 0) + s.seg);
    // uma barra por dia; em "Tudo", uma por mês, nos últimos 12 meses
    let barras = n
        ? Array.from({ length: n }, (_, i) => {
            let d = atras(n - 1 - i),
              k = ot(d);
            return { k, s: porDia.get(k) || 0, r: `${sem[d.getDay()]}, ${__mpBR(k)}`, e: n === 7 ? sem[d.getDay()] : __mpBR(k) };
          })
        : Array.from({ length: 12 }, (_, i) => {
            let d = new Date();
            d.setDate(1);
            d.setMonth(d.getMonth() - (11 - i));
            let k = ot(d).slice(0, 7);
            return { k, s: soma(L.filter((s) => s.dia.startsWith(k))), r: `${meses[d.getMonth()]} de ${d.getFullYear()}`, e: meses[d.getMonth()] };
          }),
      maxMin = Math.max(...barras.map((b) => b.s)) / 60,
      topo = [5, 10, 20, 30, 60, 120, 180, 240, 360, 480, 720, 960, 1440].find((v) => v >= maxMin) || Math.ceil(maxMin / 1200) * 1200,
      eixo = (v) => (v < 60 ? String(v).replace(".", ",") + " min" : (v / 60).toLocaleString("pt-BR") + " h"),
      B = barras.length,
      marcas = B <= 12 ? barras.map((_, i) => i) : [0, Math.floor((B - 1) / 3), Math.floor(((B - 1) * 2) / 3), B - 1],
      foco = barras[sel],
      total = soma(L),
      mats = __tpPorMateria(L),
      maior = mats[0]?.seg || 1,
      semTempo = mats.length ? __ciEd().discs.filter((d) => !mats.some((m) => m.k === Z(d.n))) : [],
      ult = todas.filter((s) => s.seg >= 60).sort((a, b) => b.f - a.f).slice(0, 12),
      num = (v, r) => h("div", null, h("strong", null, v), h("span", null, r)),
      curso = __tpTimer()?.s.id;
    return h(
      "section",
      { className: "ov-g tp-e" },
      h(
        "div",
        { className: "ov-g-top" },
        h("div", null, h("span", { className: "small-label" }, "CRONÔMETRO"), h("h2", null, "Tempo de estudo")),
        h(
          "div",
          { className: "ed-filtro", role: "group", "aria-label": "Período" },
          [7, 30, 90, 0].map((v) =>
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
                  __rdSS("audis:tp-per", String(v));
                },
              },
              v ? v + " dias" : "Tudo",
            ),
          ),
        ),
      ),
      todas.length
        ? h(
            __rdR.Fragment,
            null,
            h(
              "div",
              { className: "tp-nums" },
              num(__ovTMin(soma(todas.filter((s) => s.dia === hoje))), "hoje"),
              num(__ovTMin(total), n ? `em ${n} dias` : "no total"),
              num(porDia.size, porDia.size === 1 ? "dia com estudo" : "dias com estudo"),
              num(__ovTMin(porDia.size ? total / porDia.size : 0), "por dia com estudo"),
            ),
            h("p", { className: "ov-g-res", role: "status" }, foco ? h(__rdR.Fragment, null, h("b", null, __ovTMin(foco.s)), " · ", foco.r) : n ? "Tempo por dia" : "Tempo por mês, nos últimos 12 meses"),
            h(
              "div",
              { className: "ov-g-area" },
              h("div", { className: "ov-g-eixo", "aria-hidden": !0 }, h("span", null, eixo(topo)), h("span", null, eixo(topo / 2)), h("span", null, "0")),
              h(
                "div",
                { className: "ov-g-plot n" + (B === 12 ? 7 : B), onMouseLeave: () => setSel(-1) },
                barras.map((b, i) =>
                  h(
                    "button",
                    {
                      key: b.k,
                      type: "button",
                      className: i === sel ? "on" : "",
                      "aria-label": `${b.r}: ${__ovTMin(b.s)}`,
                      title: `${b.r}: ${__ovTMin(b.s)}`,
                      onMouseEnter: () => setSel(i),
                      onFocus: () => setSel(i),
                      onClick: () => setSel(i),
                    },
                    b.s >= 1 ? h("i", { style: { height: Math.max(2, (b.s / 60 / topo) * 100) + "%" } }) : null,
                  ),
                ),
              ),
            ),
            h(
              "div",
              { className: "ov-g-dias", "aria-hidden": !0 },
              marcas.map((i, j) =>
                h("span", { key: i, style: { left: ((i + 0.5) / B) * 100 + "%" }, className: B <= 12 ? "" : j === 0 ? "ini" : j === marcas.length - 1 ? "fim" : "" }, barras[i].e),
              ),
            ),
            h("h3", { className: "tp-h" }, "Por matéria e tópico"),
            mats.length ? null : h("p", { className: "meta" }, "Nenhum estudo neste período."),
            h(
              "ul",
              { className: "tp-mats" },
              mats.map((m, i) => {
                let on = aberta[m.k] ?? i === 0;
                return h(
                  "li",
                  { key: m.k },
                  h(
                    "button",
                    { type: "button", className: "tp-mat", "aria-expanded": on, onClick: () => setAberta({ ...aberta, [m.k]: !on }) },
                    h("span", { className: "tp-mat-n" }, h("i", { "aria-hidden": !0 }, on ? "▾" : "▸"), m.n),
                    h("span", { className: "tp-mat-v" }, h("b", null, __ovTMin(m.seg)), h("small", null, Math.round((m.seg / total) * 100) + "%")),
                    h("span", { className: "tp-bar", "aria-hidden": !0 }, h("i", { style: { width: Math.max(1, (m.seg / maior) * 100) + "%" } })),
                  ),
                  on
                    ? h(
                        "ul",
                        { className: "tp-tops" },
                        m.tops.map((t) => {
                          let href = __tpHref(t.k);
                          return h(
                            "li",
                            { key: t.k },
                            h(
                              "span",
                              { className: "tp-top-n" },
                              href ? h(re, { className: "text-link", href, title: t.n }, t.n) : t.n,
                              h("small", null, (t.vezes ? (t.vezes === 1 ? "1 sessão · " : t.vezes + " sessões · ") : "") + "último em " + __mpBR(t.dia)),
                            ),
                            h("b", null, __ovTMin(t.seg)),
                          );
                        }),
                      )
                    : null,
                );
              }),
            ),
            semTempo.length ? h("p", { className: "meta tp-sem" }, h("b", null, "Sem tempo neste período: "), semTempo.map((d) => d.n).join(" · ")) : null,
            ult.length
              ? h(
                  "details",
                  { className: "ov-g-tab tp-ult" },
                  h("summary", null, "Últimas sessões"),
                  h(
                    "ul",
                    { className: "tp-tops" },
                    ult.map((s) => {
                      let a = __tpNome(s);
                      return h(
                        "li",
                        { key: s.id },
                        h("span", { className: "tp-top-n" }, a.n, h("small", null, `${a.d} · ${__mpBR(s.dia)}, ${new Date(s.ini).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`)),
                        h("b", null, __ovTMin(s.seg)),
                        s.id === curso
                          ? h("small", { className: "meta" }, "em curso")
                          : h(
                              "button",
                              {
                                type: "button",
                                className: "text-link",
                                "aria-label": `Excluir a sessão de ${__ovTMin(s.seg)} em ${a.n}`,
                                onClick: () => confirm(`Excluir esta sessão de ${__ovTMin(s.seg)} em "${a.n}"? O tempo sai das estatísticas.`) && (__tpGrava(null, s.id), __tpEmit()),
                              },
                              "Excluir",
                            ),
                      );
                    }),
                  ),
                )
              : null,
          )
        : h("p", { className: "meta" }, "Ainda não há tempo marcado. Abra um tópico (no Edital, em Mapas, na Teoria ou no Material) e toque em Iniciar na barra do cronômetro."),
    );
  }
