  // Quadro branco (módulo 49): na aba Explicações de uma página de mapa, cada ramo tem um quadro branco em tela cheia
  // para escrever e desenhar com a caneta do tablet, o dedo ou o mouse. Ferramentas: caneta, lápis (sente a pressão),
  // marca-texto, formas (linha, seta, retângulo, elipse) e borracha (apaga o traço inteiro). O quadro não tem borda:
  // dá para mover e aproximar. O desenho dos traços e os limites das ferramentas vêm da Caneta (módulo 42).
  // Coleção "lousa", um documento por ramo, id "<id da página>-<id do ramo>": { mid, pid, rid, t, up, tr: [traço] },
  // onde t é o nome do ramo quando foi salvo (serve para achar o quadro se o ramo sair da página).
  // Traço: { t, f, c, k, e, o, p, d }: t "p" caneta, "l" lápis, "m" marca-texto ou "f" forma; f a forma ("l" linha,
  // "s" seta, "r" retângulo, "o" elipse; d tem os dois cantos); c, k, e, o e p como na Caneta; d pontos do quadro em
  // quartos de pixel, cada um como diferença do anterior.
  var __qbS = { pags: {}, pend: {}, tent: {}, listeners: new Set(), err: "" };
  var __qbCfK = "audis:qb-ajustes";
  var __qbTxK = "audis:qb-texto";
  var __qbZ = [0.2, 5];
  var __qbFormas = { l: "Linha", s: "Seta", r: "Retângulo", o: "Elipse" };
  var __qbPtsC = new WeakMap();
  function __qbEmit() {
    __qbS.listeners.forEach((f) => {
      try {
        f();
      } catch {}
    });
  }
  function __qbOk(s) {
    return !!s && typeof s.d == "string" && /^-?\d+( -?\d+)+$/.test(s.d) && (s.t === "p" || s.t === "l" || s.t === "m" || (s.t === "f" && !!__qbFormas[s.f]));
  }
  // acompanha os quadros de uma página enquanto ela está na tela
  function __qbUse(pid) {
    let [, f] = __rdR.useReducer((x) => x + 1, 0);
    __rdR.useEffect(() => {
      let vivo = !0,
        parar = null,
        P = (v) => {
          __qbS.pags[pid] = { ...__qbS.pags[pid], ...v };
          __qbEmit();
        };
      __qbS.listeners.add(f);
      __qbS.pags[pid] = { docs: {}, ...__qbS.pags[pid], ok: !1, falhou: !1 };
      (async () => {
        try {
          let db = await ka("db");
          if (!vivo) return;
          if (!db) return P({ falhou: !0 });
          parar = db
            .collection("lousa")
            .where("pid", "==", pid)
            .onSnapshot(
              (snap) => {
                let m = {};
                for (let d of snap.docs) {
                  if (!d.exists) continue;
                  let x = d.data();
                  x && Array.isArray(x.tr) && (m[d.id] = { ...x, tr: x.tr.filter(__qbOk) });
                }
                for (let [k, v] of Object.entries(__qbS.pend)) v.pid === pid && (m[k] = v);
                P({ docs: m, ok: !0, falhou: !1 });
              },
              () => P({ falhou: !0 }),
            );
        } catch {
          P({ falhou: !0 });
        }
      })();
      return () => {
        vivo = !1;
        typeof parar == "function" && parar();
        __qbS.listeners.delete(f);
      };
    }, [pid]);
    return __qbS.pags[pid] || { docs: {}, ok: !1, falhou: !1 };
  }
  function __qbGrava(id) {
    clearTimeout(__qbS.tent[id]);
    delete __qbS.tent[id];
    return __qdQueue("qb:" + id, async () => {
      let cur = __qbS.pend[id];
      if (!cur) return;
      try {
        let db = await ka("db");
        if (!db) throw { code: "unavailable" };
        cur.tr.length ? await db.doc("lousa/" + id).set(cur) : await db.doc("lousa/" + id).delete();
        __qbS.pend[id] === cur && delete __qbS.pend[id];
        __qbS.err && ((__qbS.err = ""), __qbEmit());
      } catch {
        // o que não foi salvo continua na fila e é tentado de novo sozinho
        __qbS.err = "Não foi possível salvar o quadro agora. Deixe o app aberto: ele tenta de novo sozinho.";
        clearTimeout(__qbS.tent[id]);
        __qbS.tent[id] = setTimeout(() => __qbGrava(id), 8e3);
        __qbEmit();
      }
    });
  }
  function __qbPut(id, doc) {
    let P = __qbS.pags[doc.pid];
    doc = { ...doc, up: __qdNow() };
    __qbS.pags[doc.pid] = { ...P, docs: { ...P?.docs, [id]: doc } };
    __qbS.pend[id] = doc;
    __qbEmit();
    return __qbGrava(id);
  }
  // a página do mapa foi excluída: os quadros dela vão junto
  async function __qbDrop(pid) {
    for (let [k, v] of Object.entries(__qbS.pend))
      if (v.pid === pid) {
        delete __qbS.pend[k];
        clearTimeout(__qbS.tent[k]);
      }
    delete __qbS.pags[pid];
    try {
      let db = await ka("db");
      if (!db) return;
      let snap = await db.collection("lousa").where("pid", "==", pid).get();
      for (let d of snap.docs) await __qdQueue("qb:" + d.id, () => db.doc("lousa/" + d.id).delete());
    } catch {}
  }
  function __qbCod(pts) {
    return __cnCod(pts.map(([x, y]) => [x * 2, y * 2]));
  }
  function __qbPts(s) {
    let c = __qbPtsC.get(s);
    c || __qbPtsC.set(s, (c = __cnDec(s.d).map(([x, y]) => [x / 2, y / 2])));
    return c;
  }
  // linhas que formam o traço, cada uma uma lista de pontos: para a borracha e para o tamanho do desenho
  function __qbLinhas(s) {
    let P = __qbPts(s);
    if (s.t !== "f" || P.length < 2) return [P];
    let [[x0, y0], [x1, y1]] = P;
    if (s.f === "r")
      return [
        [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
          [x0, y0],
        ],
      ];
    if (s.f === "o") {
      let o = [];
      for (let i = 0; i <= 40; i++) {
        let a = (i / 40) * 2 * Math.PI;
        o.push([(x0 + x1) / 2 + ((x1 - x0) / 2) * Math.cos(a), (y0 + y1) / 2 + ((y1 - y0) / 2) * Math.sin(a)]);
      }
      return [o];
    }
    if (s.f === "l") return [P];
    let a = Math.atan2(y1 - y0, x1 - x0),
      l = Math.min(10 + 3 * (s.e || 2), Math.hypot(x1 - x0, y1 - y0) * 0.6),
      q = (d) => [x1 - l * Math.cos(a + d), y1 - l * Math.sin(a + d)];
    return [P, [q(0.5), [x1, y1], q(-0.5)]];
  }
  function __qbForma(s) {
    return __qbLinhas(s)
      .map((L) => "M" + L.map(([x, y]) => Math.round(x * 10) / 10 + " " + Math.round(y * 10) / 10).join("L"))
      .join("");
  }
  // retângulo que contém todos os traços
  function __qbCaixa(tr) {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (let s of tr) {
      let m = (s.e || 2) / 2;
      for (let L of __qbLinhas(s))
        for (let [x, y] of L) b = [Math.min(b[0], x - m), Math.min(b[1], y - m), Math.max(b[2], x + m), Math.max(b[3], y + m)];
    }
    return b[0] === Infinity ? null : b;
  }
  function __qbTraco(s, i) {
    let base = s.t === "f" ? "p" : s.t,
      pts = __qbPts(s),
      e = __cnNum(s.e, [0.3, 60], __cnPad[base].e),
      cor = __cnCor(base, s),
      fita = s.t === "l" && typeof s.p == "string" && s.p.length === pts.length && /^[1-9]+$/.test(s.p);
    return __rdR.createElement("path", {
      key: i,
      stroke: cor,
      style: {
        strokeWidth: fita ? 0.6 : e,
        ...(fita ? { fill: cor } : {}),
        ...(base === "p" ? {} : { opacity: __cnNum(s.o, [0.05, 1], __cnPad[base].o) }),
      },
      d: s.t === "f" ? __qbForma(s) : fita ? __cnFita(pts, __cnLarg([...s.p].map((v) => v / 9), e)) : __cnPath(pts),
    });
  }
  // botão de cada ramo na aba Explicações
  function __QBBotao({ tem, nome, onClick }) {
    return __rdR.createElement(
      "button",
      { type: "button", className: "qd-btn qb-abrir" + (tem ? " tem" : ""), "aria-label": "Quadro branco: " + nome + (tem ? " (com anotações)" : ""), onClick },
      tem ? "✎ Quadro branco · com anotações" : "✎ Quadro branco",
    );
  }
  // quadros de ramos que não estão mais na página (excluídos, ou a página foi lida de novo)
  function __qbSoltos(page, docs) {
    let vivos = new Set(page.ramos.map((b) => page.id + "-" + b.id));
    return Object.entries(docs)
      .filter(([id, d]) => !vivos.has(id) && d.tr.length)
      .map(([id, d]) => ({ id, rid: d.rid, t: d.t || "Ramo sem nome" }));
  }
  // conteúdo do ramo ao lado do quadro: o mesmo da aba Explicações
  function __QBTexto({ page, ramo }) {
    let h = __rdR.createElement,
      bloco = ({ s, e }) => [
        s ? h("p", { key: "s" }, s) : null,
        e ? h("p", { key: "e", className: "mx-ex" }, h("span", { className: "small-label" }, "EXEMPLO"), e) : null,
      ];
    return h(
      "section",
      { className: "qb-texto mx", tabIndex: 0, "aria-label": "Conteúdo do ramo" },
      bloco(__rrNota(page, ramo)),
      h(
        "ul",
        { className: "mm-items" },
        ramo.itens.map((x) =>
          h(
            "li",
            { key: x.id },
            h(
              "span",
              null,
              x.m ? h("span", { className: "mm-mark" }, __mpMarks[x.m]) : null,
              __mpParts(x.x).map((p, q) => (p.g ? h("b", { key: q, className: "mm-ctx" }, p.g) : h(__rdR.Fragment, { key: q }, p.t))),
            ),
            bloco(__rrNota(page, ramo, x)),
          ),
        ),
      ),
    );
  }
  function __QB({ map, page, rid, nome, onFechar }) {
    let h = __rdR.createElement,
      R = __rdR,
      id = page.id + "-" + rid,
      P = __qbUse(page.id),
      tr = P.docs[id]?.tr || __qbVazio,
      pronto = P.ok,
      [fer, setFer0] = R.useState(__qbS.fer || "p"),
      setFer = (v) => setFer0((__qbS.fer = v)),
      [forma, setForma0] = R.useState(__qbS.forma || "s"),
      setForma = (v) => setForma0((__qbS.forma = v)),
      [cf, setCf] = R.useState(() => {
        try {
          return __cnCfg(JSON.parse(localStorage.getItem(__qbCfK) || "null"));
        } catch {
          return __cnCfg(null);
        }
      }),
      // o mesmo ajuste da Caneta: "" ou "d" o dedo desenha, "r" o dedo move o quadro
      [dedo, setDedo0] = R.useState(() => {
        try {
          return localStorage.getItem(__cnLSK) || "";
        } catch {
          return "";
        }
      }),
      [v, setV0] = R.useState({ x: 0, y: 0, z: 1 }),
      [conf, setConf] = R.useState(!1),
      [aviso, setAviso] = R.useState(""),
      // o texto do ramo aparece ao abrir; a escolha de esconder fica no aparelho
      [texto, setTexto0] = R.useState(() => {
        try {
          return localStorage.getItem(__qbTxK) !== "n";
        } catch {
          return !0;
        }
      }),
      setTexto = (x) => {
        setTexto0(x);
        try {
          localStorage.setItem(__qbTxK, x ? "s" : "n");
        } catch {}
      },
      // quadro de ramo que saiu da página não tem texto para mostrar
      ramo = page.ramos.find((b) => b.id === rid),
      [, passo] = R.useReducer((x) => x + 1, 0),
      dlg = R.useRef(null),
      svg = R.useRef(null),
      vivo = R.useRef(null),
      vivoM = R.useRef(null),
      st = R.useRef({ v: { x: 0, y: 0, z: 1 }, hist: [], fut: [], des: null, toques: new Map(), gesto: null, visto: !1 }).current,
      // a forma usa a cor e a espessura da caneta
      aj = fer === "f" ? "p" : fer,
      atual = () => __qbS.pags[page.id]?.docs[id]?.tr || __qbVazio;
    let setV = (n) => setV0((st.v = n)),
      setDedo = (x) => {
        setDedo0(x);
        try {
          localStorage.setItem(__cnLSK, x);
        } catch {}
      },
      ajusta = (t, x) => {
        let n = __cnCfg({ ...cf, [t]: { ...cf[t], ...x } });
        setCf(n);
        try {
          localStorage.setItem(__qbCfK, JSON.stringify(n));
        } catch {}
      };
    R.useEffect(() => {
      let d = dlg.current,
        s = svg.current,
        seg = (e) => e.cancelable && e.preventDefault(),
        // a roda do mouse move; com Ctrl (ou o gesto de pinça do touchpad), aproxima
        roda = (e) => {
          e.preventDefault();
          let c = canto(e);
          e.ctrlKey ? zoom(st.v.z * Math.exp(-e.deltaY * 0.01), c) : setV({ ...st.v, x: st.v.x - e.deltaX, y: st.v.y - e.deltaY });
        };
      d.open || d.showModal();
      // sem isto o tablet tenta rolar, dar zoom na página ou selecionar enquanto se escreve
      s.addEventListener("touchstart", seg, { passive: !1 });
      s.addEventListener("touchmove", seg, { passive: !1 });
      s.addEventListener("wheel", roda, { passive: !1 });
      return () => {
        s.removeEventListener("touchstart", seg);
        s.removeEventListener("touchmove", seg);
        s.removeEventListener("wheel", roda);
        d.open && d.close();
      };
    }, []);
    let canto = (e) => {
        let r = svg.current.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
      },
      zoom = (z, c) => {
        let r = svg.current.getBoundingClientRect(),
          a = st.v;
        c = c || [r.width / 2, r.height / 2];
        z = Math.max(__qbZ[0], Math.min(__qbZ[1], z));
        setV({ z, x: c[0] - ((c[0] - a.x) / a.z) * z, y: c[1] - ((c[1] - a.y) / a.z) * z });
      },
      verTudo = () => {
        let b = __qbCaixa(atual()),
          r = svg.current.getBoundingClientRect();
        if (!b || !r.width) return setV({ x: 0, y: 0, z: 1 });
        let z = Math.max(__qbZ[0], Math.min(1, (r.width - 40) / (b[2] - b[0] || 1), (r.height - 40) / (b[3] - b[1] || 1)));
        setV({ z, x: r.width / 2 - ((b[0] + b[2]) / 2) * z, y: r.height / 2 - ((b[1] + b[3]) / 2) * z });
      };
    // ao abrir, se o que está escrito não cabe na tela (outro aparelho, tablet virado), mostra tudo
    R.useEffect(() => {
      if (!pronto || st.visto) return;
      st.visto = !0;
      let b = __qbCaixa(atual()),
        r = svg.current.getBoundingClientRect();
      b && (b[0] < 0 || b[1] < 0 || b[2] > r.width || b[3] > r.height) && verTudo();
    }, [pronto]);
    let salvar = (novo) => {
        __qbPut(id, { mid: map.id, pid: page.id, rid, t: nome, tr: novo });
      },
      gravar = (novo, semHist) => {
        if (novo.length > atual().length && JSON.stringify(novo).length > __cnMax) {
          setAviso("Este quadro já está cheio. Apague alguma coisa para continuar.");
          return;
        }
        setAviso("");
        if (!semHist) {
          st.hist.push(atual());
          st.hist.length > 60 && st.hist.shift();
        }
        st.fut = [];
        salvar(novo);
      },
      volta = (de, para) => {
        if (!st[de].length || st.des) return;
        st[para].push(atual());
        salvar(st[de].pop());
        setAviso("");
        passo();
      };
    // ponto do quadro (não da tela) onde a caneta está, com a força
    let pos = (e) => {
        let [x, y] = canto(e);
        return [(x - st.v.x) / st.v.z, (y - st.v.y) / st.v.z, e.pressure > 0 ? e.pressure : 0.02];
      },
      novaForma = (d) => ({ t: "f", f: d.f, e: d.cf.e, d: __qbCod([d.pts[0], d.pts[d.pts.length - 1]]) }),
      pinta = (d) =>
        d.v.setAttribute(
          "d",
          d.fer === "f" ? __qbForma(novaForma(d)) : d.pr ? __cnFita(d.pts, __cnLarg(d.pts.map((p) => p[2]), d.cf.e)) : __cnPath(d.pts),
        ),
      apagarEm = (p) => {
        let d = st.des,
          raio = cf.b.e / st.v.z,
          fica = atual().filter((s) => {
            let R2 = raio + (s.e || 2) / 2;
            return !__qbLinhas(s).some((L) =>
              L.length === 1
                ? Math.hypot(p[0] - L[0][0], p[1] - L[0][1]) <= R2
                : L.some((q, i) => i > 0 && __cnDist(p, L[i - 1], q) <= R2),
            );
          });
        if (fica.length === atual().length) return;
        // um gesto de borracha inteiro é um passo só do Desfazer
        gravar(fica, d.jaGuardou);
        d.jaGuardou = !0;
      },
      // apaga também entre dois pontos, para o gesto rápido não pular traços
      apagarAte = (a, b) => {
        let n = Math.min(60, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cf.b.e / st.v.z)) || 1);
        for (let i = 1; i <= n; i++) apagarEm([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
      },
      largar = () => {
        st.des?.v?.setAttribute("d", "");
        st.des = null;
      },
      // recomeça a conta do gesto dos dedos a partir de onde eles estão agora
      gesto = () => {
        st.gesto = st.toques.size ? { v: st.v, de: [...st.toques.entries()].slice(0, 2).map(([i, p]) => [i, p]), t: Date.now() } : null;
      };
    let comeca = (e) => {
        let apaga = fer === "b" || e.button === 5 || !!(e.buttons & 32),
          p = pos(e),
          d = (st.des = { id: e.pointerId, tipo: e.pointerType, apaga, fer, f: forma, cf: cf[aj], pts: [p] });
        d.pr = !apaga && fer === "l" && cf.l.pr && e.pointerType === "pen";
        if (apaga) return apagarEm(p);
        let el = (d.v = (fer === "m" ? vivoM : vivo).current),
          cor = __cnCor(aj, d.cf);
        el.setAttribute("stroke", cor);
        el.style.strokeWidth = d.pr ? 0.6 : d.cf.e;
        el.style.fill = d.pr ? cor : "";
        el.style.opacity = d.cf.o || 1;
        pinta(d);
      },
      down = (e) => {
        if (!pronto || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.preventDefault();
        setConf(!1);
        try {
          svg.current.setPointerCapture(e.pointerId);
        } catch {}
        if (e.pointerType === "touch") {
          // a mão apoiada enquanto a caneta escreve não conta
          if (st.des && st.des.tipo !== "touch") return;
          st.toques.set(e.pointerId, canto(e));
          if (st.toques.size === 1 && dedo !== "r") return comeca(e);
          // segundo dedo: era para mover ou aproximar, não para desenhar
          largar();
          return gesto();
        }
        if (st.des) {
          if (e.pointerType !== "pen" || st.des.tipo !== "touch") return;
          largar();
        }
        if (e.pointerType === "pen") {
          // a mão encostou pouco antes da caneta: desfaz o que ela moveu
          st.gesto && Date.now() - st.gesto.t < 600 && setV(st.gesto.v);
          st.toques.clear();
          st.gesto = null;
          // primeira vez que uma caneta aparece: daqui em diante o dedo move o quadro
          dedo || setDedo("r");
        }
        comeca(e);
      },
      move = (e) => {
        if (e.pointerType === "touch" && st.toques.has(e.pointerId)) {
          st.toques.set(e.pointerId, canto(e));
          let g = st.gesto;
          if (g) {
            let [a, b] = g.de,
              A = st.toques.get(a[0]),
              B = b && st.toques.get(b[0]);
            if (!A || (b && !B)) return;
            if (!b) return setV({ z: g.v.z, x: g.v.x + A[0] - a[1][0], y: g.v.y + A[1] - a[1][1] });
            let dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) || 1,
              z = Math.max(__qbZ[0], Math.min(__qbZ[1], (g.v.z * dist(A, B)) / dist(a[1], b[1]))),
              m0 = [(a[1][0] + b[1][0]) / 2, (a[1][1] + b[1][1]) / 2],
              m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
            return setV({ z, x: m[0] - ((m0[0] - g.v.x) / g.v.z) * z, y: m[1] - ((m0[1] - g.v.y) / g.v.z) * z });
          }
        }
        let d = st.des;
        if (!d || d.id !== e.pointerId) return;
        let ev = e.nativeEvent,
          L = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
        for (let x of L.length ? L : [ev]) {
          let p = pos(x),
            u = d.pts[d.pts.length - 1];
          if (Math.hypot(p[0] - u[0], p[1] - u[1]) * st.v.z < 1) continue;
          d.apaga && apagarAte(u, p);
          d.pts.push(p);
        }
        d.apaga || pinta(d);
      },
      fim = (e, cancelou) => {
        st.toques.delete(e.pointerId) && st.gesto && gesto();
        let d = st.des;
        if (!d || d.id !== e.pointerId) return;
        largar();
        if (d.apaga || cancelou) return;
        let base = { c: d.cf.c, ...(d.cf.k ? { k: d.cf.k } : {}) };
        if (d.fer === "f") {
          let a = d.pts[0],
            b = d.pts[d.pts.length - 1];
          // um toque sem arrastar não faz forma
          Math.hypot(a[0] - b[0], a[1] - b[1]) * st.v.z < 6 || gravar([...atual(), { ...novaForma(d), ...base }]);
          return;
        }
        let pts = __cnSimp(d.pts, (d.pr ? 0.3 : 0.45) / Math.max(1, st.v.z));
        gravar([
          ...atual(),
          {
            t: d.fer,
            ...base,
            e: d.cf.e,
            ...(d.cf.o ? { o: d.cf.o } : {}),
            ...(d.pr ? { p: pts.map((q) => Math.max(1, Math.min(9, Math.round(q[2] * 9)))).join("") } : {}),
            d: __qbCod(pts),
          },
        ]);
      };
    let bt = (k, rot) => h("button", { type: "button", className: fer === k ? "on" : "", "aria-pressed": fer === k, onClick: () => setFer(k) }, rot),
      regua = (rot, campo, fmt) => {
        let [min, max, step] = __cnLim[aj][campo];
        return h(
          "label",
          { className: "cn-ctl" },
          h("span", null, rot),
          h("input", { type: "range", min, max, step, value: cf[aj][campo], onChange: (e) => ajusta(aj, { [campo]: Number(e.target.value) }) }),
          h("output", null, fmt(cf[aj][campo])),
        );
      },
      px = (x) => String(Math.round(x * 10) / 10).replace(".", ",") + " px";
    // os traços prontos só são refeitos quando mudam, não a cada movimento do quadro
    let camM = R.useMemo(() => tr.map((s, i) => (s.t === "m" ? __qbTraco(s, i) : null)), [tr]),
      cam = R.useMemo(() => tr.map((s, i) => (s.t === "m" ? null : __qbTraco(s, i))), [tr]),
      tf = "translate(" + v.x + " " + v.y + ") scale(" + v.z + ")",
      erro = aviso || __qbS.err;
    return h(
      "dialog",
      {
        ref: dlg,
        className: "qb",
        "aria-label": "Quadro branco: " + nome,
        onCancel: (e) => {
          e.preventDefault();
          onFechar();
        },
        onClose: onFechar,
        onKeyDown: (e) => {
          if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
          e.preventDefault();
          e.shiftKey ? volta("fut", "hist") : volta("hist", "fut");
        },
      },
      h(
        "div",
        { className: "qb-topo" },
        h("div", { className: "qb-nome" }, h("span", { className: "small-label" }, "QUADRO BRANCO"), h("b", null, nome)),
        h(
          "div",
          { className: "qb-acoes" },
          ramo
            ? h("button", { type: "button", className: "qd-btn", "aria-expanded": texto, onClick: () => setTexto(!texto) }, texto ? "Esconder o texto" : "Mostrar o texto")
            : null,
          h("button", { type: "button", className: "qd-btn pri", onClick: onFechar }, "Fechar"),
        ),
      ),
      h(
        "div",
        { className: "qb-barra", role: "toolbar", "aria-label": "Ferramentas do quadro" },
        h(
          "div",
          { className: "mp-switch", role: "group", "aria-label": "Ferramenta" },
          bt("p", "Caneta"),
          bt("l", "Lápis"),
          bt("m", "Marca-texto"),
          bt("f", "Formas"),
          bt("b", "Borracha"),
        ),
        h(
          "div",
          { className: "qb-grupo" },
          h("button", { type: "button", className: "qd-btn", disabled: !st.hist.length, onClick: () => volta("hist", "fut") }, "Desfazer"),
          h("button", { type: "button", className: "qd-btn", disabled: !st.fut.length, onClick: () => volta("fut", "hist") }, "Refazer"),
          conf
            ? h(
                "span",
                { className: "qd-conf" },
                "Apagar o quadro inteiro? ",
                h(
                  "button",
                  {
                    type: "button",
                    className: "qd-btn danger",
                    onClick: () => {
                      setConf(!1);
                      gravar([]);
                    },
                  },
                  "Apagar",
                ),
                h("button", { type: "button", className: "qd-btn", onClick: () => setConf(!1) }, "Cancelar"),
              )
            : tr.length
              ? h("button", { type: "button", className: "qd-btn", onClick: () => setConf(!0) }, "Apagar tudo")
              : null,
        ),
        h("i", { className: "qb-quebra", "aria-hidden": !0 }),
        fer === "f"
          ? h(
              "div",
              { className: "mp-switch", role: "group", "aria-label": "Forma" },
              Object.entries(__qbFormas).map(([k, n]) =>
                h("button", { key: k, type: "button", className: forma === k ? "on" : "", "aria-pressed": forma === k, onClick: () => setForma(k) }, n),
              ),
            )
          : null,
        fer === "b"
          ? null
          : h(
              "div",
              { className: "cn-cores", role: "group", "aria-label": "Cor" },
              __cnCores[aj].map((c, i) =>
                h("button", {
                  key: i,
                  type: "button",
                  className: "cn-cor" + (!cf[aj].k && cf[aj].c === i ? " on" : ""),
                  style: { background: c },
                  "aria-label": __cnNomes[aj][i],
                  "aria-pressed": !cf[aj].k && cf[aj].c === i,
                  title: __cnNomes[aj][i],
                  onClick: () => ajusta(aj, { c: i, k: "" }),
                }),
              ),
              h(
                "label",
                { className: "cn-cor cn-livre" + (cf[aj].k ? " on" : ""), title: "Outra cor", style: cf[aj].k ? { background: cf[aj].k } : null },
                h("input", { type: "color", value: __cnCor(aj, cf[aj]), "aria-label": "Outra cor", onChange: (e) => ajusta(aj, { k: e.target.value }) }),
              ),
            ),
        regua(fer === "b" ? "Tamanho" : "Espessura", "e", px),
        fer === "m" || fer === "l" ? regua("Opacidade", "o", (x) => Math.round(x * 100) + "%") : null,
      ),
      erro ? h("p", { className: "understood-error qb-erro", role: "alert" }, erro) : null,
      h(
        "div",
        { className: "qb-meio" },
        ramo && texto ? h(__QBTexto, { page, ramo }) : null,
        h(
        "div",
          { className: "qb-area" },
          h(
            "svg",
            {
              ref: svg,
              className: "qb-tela" + (fer === "b" ? " borracha" : ""),
              role: "img",
              "aria-label": "Área de desenho",
              onPointerDown: down,
              onPointerMove: move,
              onPointerUp: (e) => fim(e, !1),
              onPointerCancel: (e) => fim(e, !0),
            },
            h("g", { transform: tf }, h("g", null, camM), h("path", { ref: vivoM, d: "" }), h("g", null, cam), h("path", { ref: vivo, d: "" })),
          ),
          pronto
            ? tr.length
              ? null
              : h("p", { className: "qb-dica" }, "Escreva ou desenhe aqui. Com dois dedos você move e aproxima o quadro.")
            : h("p", { className: "qb-dica", role: "status" }, P.falhou ? "Não foi possível abrir o quadro agora. Feche e tente de novo." : "Abrindo o quadro…"),
          h(
            "div",
            { className: "qb-zoom" },
            dedo
              ? h("button", { type: "button", className: "qd-btn", title: "Mudar o que o dedo faz", onClick: () => setDedo(dedo === "r" ? "d" : "r") }, dedo === "r" ? "Dedo: move" : "Dedo: desenha")
              : null,
            h("button", { type: "button", className: "qd-btn sq", "aria-label": "Afastar", onClick: () => zoom(st.v.z / 1.25) }, "−"),
            h("button", { type: "button", className: "qd-btn sq qb-pct", title: "Voltar a 100%", "aria-label": "Zoom em " + Math.round(v.z * 100) + "%. Voltar a 100%", onClick: () => zoom(1) }, Math.round(v.z * 100) + "%"),
            h("button", { type: "button", className: "qd-btn sq", "aria-label": "Aproximar", onClick: () => zoom(st.v.z * 1.25) }, "+"),
            h("button", { type: "button", className: "qd-btn", disabled: !tr.length, onClick: verTudo }, "Ver tudo"),
          ),
        ),
      ),
    );
  }
  var __qbVazio = [];
