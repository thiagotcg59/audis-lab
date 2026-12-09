  // Caneta (módulo 42): na aba Ramos de uma página de mapa, o aluno escreve e marca por cima do texto, com a caneta
  // do tablet, o dedo ou o mouse. Ferramentas: caneta, marca-texto e borracha (apaga o traço inteiro).
  // Coleção "tinta", um documento por página de mapa (mesmo id da página): { mid, up, tr: [traço] }.
  // Traço: { a, w, t, c, d }
  //   a  âncora: "r-<id do ramo>" ou "i-<id da afirmação>" (o elemento "mp-" + a da aba Ramos). O traço fica preso ao
  //      ramo ou à afirmação mais perto dele e anda junto quando a tela muda (uma explicação abre, outro ramo cresce);
  //   w  largura da âncora quando o traço foi feito: em outra largura de tela o traço é desenhado na mesma proporção;
  //   t  "p" caneta ou "m" marca-texto; c  índice da cor em __cnCores[t];
  //   d  pontos a partir do canto da âncora, em meios pixels, cada um como diferença do anterior: "x y dx dy dx dy".
  // Traço de ramo ou afirmação que não existe mais sai na próxima gravação. O documento não passa de __cnMax.
  var __cnS = { docs: {}, pend: {}, ready: !1, loaded: !1, listeners: new Set(), err: "" };
  var __cnCores = { p: ["#22262a", "#1d4fd8", "#d02f2f"], m: ["#ffe14d", "#9be58a", "#ff9ec4"] };
  var __cnNomes = { p: ["Preto", "Azul", "Vermelho"], m: ["Amarelo", "Verde", "Rosa"] };
  var __cnMax = 235e3;
  var __cnLSK = "audis:cn-dedo";
  var __cnCache = new Map();
  function __cnEmit() {
    __cnS.listeners.forEach((f) => {
      try {
        f();
      } catch {}
    });
  }
  function __cnOk(s) {
    return !!s && typeof s.a == "string" && typeof s.d == "string" && /^-?\d+( -?\d+)+$/.test(s.d) && s.w > 0 && (s.t === "p" || s.t === "m");
  }
  function __cnInit() {
    if (__cnS.ready) return;
    __cnS.ready = !0;
    (async () => {
      let db = await ka("db");
      if (!db) {
        __cnS.loaded = !0;
        __cnEmit();
        return;
      }
      try {
        db.collection("tinta")
          .limit(1e3)
          .onSnapshot(
            (snap) => {
              let m = {};
              for (let d of snap.docs) {
                if (!d.exists) continue;
                let x = d.data();
                x && Array.isArray(x.tr) && (m[d.id] = x.tr.filter(__cnOk));
              }
              for (let [k, v] of Object.entries(__cnS.pend)) m[k] = v;
              __cnS.docs = m;
              __cnS.loaded = !0;
              __cnEmit();
            },
            () => {},
          );
      } catch {}
    })();
  }
  function __cnUse() {
    let [, f] = __rdR.useReducer((x) => x + 1, 0);
    __rdR.useEffect(() => {
      __cnInit();
      __cnS.listeners.add(f);
      return () => {
        __cnS.listeners.delete(f);
      };
    }, []);
  }
  function __cnPut(pid, mid, tr) {
    __cnS.docs[pid] = tr;
    __cnS.pend[pid] = tr;
    __cnEmit();
    return __qdQueue("cn:" + pid, async () => {
      let cur = __cnS.pend[pid] || tr;
      try {
        let db = await ka("db");
        if (!db) throw { code: "unavailable" };
        cur.length ? await db.doc("tinta/" + pid).set({ mid, up: __qdNow(), tr: cur }) : await db.doc("tinta/" + pid).delete();
        __cnS.err = "";
      } catch {
        __cnS.err = "Não foi possível salvar as anotações agora. Elas são salvas de novo no próximo traço.";
        __cnEmit();
      } finally {
        __cnS.pend[pid] === cur && delete __cnS.pend[pid];
      }
    });
  }
  // a página do mapa foi excluída: as anotações dela vão junto
  async function __cnDrop(pid) {
    if (__cnS.loaded && !__cnS.docs[pid]) return;
    delete __cnS.docs[pid];
    delete __cnS.pend[pid];
    await __qdQueue("cn:" + pid, async () => {
      try {
        let db = await ka("db");
        db && (await db.doc("tinta/" + pid).delete());
      } catch {}
    });
  }
  function __cnCod(pts) {
    let o = [],
      px = 0,
      py = 0;
    for (let [x, y] of pts) {
      let a = Math.round(x * 2),
        b = Math.round(y * 2);
      o.push(a - px, b - py);
      px = a;
      py = b;
    }
    return o.join(" ");
  }
  function __cnDec(d) {
    let c = __cnCache.get(d);
    if (c) return c;
    let n = d.split(" ").map(Number),
      o = [],
      x = 0,
      y = 0;
    for (let i = 0; i + 1 < n.length; i += 2) {
      x += n[i];
      y += n[i + 1];
      o.push([x / 2, y / 2]);
    }
    __cnCache.size > 6e3 && __cnCache.clear();
    __cnCache.set(d, o);
    return o;
  }
  // curva suave pelos pontos: cada ponto do meio é o controle de um arco até a metade do caminho para o seguinte
  function __cnPath(pts) {
    let n = pts.length,
      r = (v) => Math.round(v * 10) / 10;
    if (!n) return "";
    let d = "M" + r(pts[0][0]) + " " + r(pts[0][1]);
    if (n === 1) return d + "l0.1 0";
    for (let i = 1; i < n - 1; i++)
      d += "Q" + r(pts[i][0]) + " " + r(pts[i][1]) + " " + r((pts[i][0] + pts[i + 1][0]) / 2) + " " + r((pts[i][1] + pts[i + 1][1]) / 2);
    return d + "L" + r(pts[n - 1][0]) + " " + r(pts[n - 1][1]);
  }
  function __cnDist(p, a, b) {
    let dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = dx * dx + dy * dy,
      t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  // tira os pontos que não mudam o desenho (Ramer-Douglas-Peucker)
  function __cnSimp(pts, tol) {
    if (pts.length < 3) return pts;
    let fica = new Uint8Array(pts.length),
      pilha = [[0, pts.length - 1]];
    fica[0] = fica[pts.length - 1] = 1;
    while (pilha.length) {
      let [a, b] = pilha.pop(),
        m = 0,
        im = -1;
      for (let i = a + 1; i < b; i++) {
        let d = __cnDist(pts[i], pts[a], pts[b]);
        d > m && ((m = d), (im = i));
      }
      if (m > tol) {
        fica[im] = 1;
        pilha.push([a, im], [im, b]);
      }
    }
    return pts.filter((_, i) => fica[i]);
  }
  // âncora mais perto do meio do traço
  function __cnAncora(geo, pts) {
    let xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]),
      cx = (Math.min(...xs) + Math.max(...xs)) / 2,
      cy = (Math.min(...ys) + Math.max(...ys)) / 2,
      fora = (v, a, b) => (v < a ? a - v : v > b ? v - b : 0),
      melhor = null,
      md = Infinity;
    for (let [id, g] of Object.entries(geo)) {
      if (!(g.w > 0)) continue;
      let d = fora(cy, g.y, g.y + g.h) + fora(cx, g.x, g.x + g.w) * 0.01;
      d < md && ((md = d), (melhor = id));
    }
    return melhor;
  }
  function __CN({ map, page }) {
    let h = __rdR.createElement,
      R = __rdR;
    __cnUse();
    let [on, setOn] = R.useState(!1),
      [fer, setFer] = R.useState("p"),
      [cor, setCor] = R.useState({ p: 0, m: 0 }),
      // dedo: "" ainda não apareceu caneta (o dedo desenha), "r" o dedo rola a página, "d" o dedo desenha
      [dedo, setDedo] = R.useState(() => {
        try {
          return localStorage.getItem(__cnLSK) || "";
        } catch {
          return "";
        }
      }),
      [geo, setGeo] = R.useState({ k: "", a: {} }),
      [oculto, setOculto] = R.useState(!1),
      [conf, setConf] = R.useState(!1),
      [aviso, setAviso] = R.useState(""),
      [nhist, setNhist] = R.useState(0),
      svgRef = R.useRef(null),
      vivoRef = R.useRef(null),
      st = R.useRef({ hist: [], des: null, ult: { t: 0, tipo: "" } }).current,
      tr = __cnS.docs[page.id] || [],
      atual = () => __cnS.docs[page.id] || [];
    st.fer = fer;
    st.cor = cor;
    st.dedo = dedo;
    st.geo = geo.a;
    st.on = on;
    let medir = () => {
      let svg = svgRef.current,
        box = svg?.parentElement;
      if (!box) return;
      let r = box.getBoundingClientRect(),
        a = {},
        k = "";
      for (let el of box.querySelectorAll('[id^="mp-i-"],[id^="mp-r-"]')) {
        let q = el.getBoundingClientRect(),
          g = { x: q.left - r.left, y: q.top - r.top, w: q.width, h: q.height },
          id = el.id.slice(3);
        a[id] = g;
        k += id + ":" + Math.round(g.x * 2) + "," + Math.round(g.y * 2) + "," + Math.round(g.w * 2) + "," + Math.round(g.h * 2) + "|";
      }
      setGeo((g) => (g.k === k ? g : { k, a }));
    };
    st.medir = medir;
    R.useLayoutEffect(medir);
    R.useEffect(() => {
      let box = svgRef.current?.parentElement,
        f = () => st.medir(),
        ro = box && typeof ResizeObserver != "undefined" ? new ResizeObserver(f) : null;
      ro?.observe(box);
      addEventListener("resize", f);
      document.fonts?.ready?.then(f).catch(() => {});
      return () => {
        ro?.disconnect();
        removeEventListener("resize", f);
      };
    }, []);
    // A caneta desenha e o dedo rola: quem decide é o touchstart, que precisa ser ouvido fora do React para poder
    // impedir a rolagem. O pointerdown chega antes dele e diz se o toque é de caneta.
    R.useEffect(() => {
      let svg = svgRef.current;
      if (!svg) return;
      let ini = (e) => {
          if (!st.on) return;
          let caneta = [...e.changedTouches].some((t) => t.touchType === "stylus") || (st.ult.tipo === "pen" && Date.now() - st.ult.t < 400);
          (caneta || st.dedo !== "r" || st.des) && e.cancelable && e.preventDefault();
        },
        mov = (e) => {
          st.des && e.cancelable && e.preventDefault();
        };
      svg.addEventListener("touchstart", ini, { passive: !1 });
      svg.addEventListener("touchmove", mov, { passive: !1 });
      return () => {
        svg.removeEventListener("touchstart", ini);
        svg.removeEventListener("touchmove", mov);
      };
    }, []);
    let gravar = (novo, semHist) => {
      let vivos = new Set();
      for (let b of page.ramos) {
        vivos.add("r-" + b.id);
        for (let x of b.itens) vivos.add("i-" + x.id);
      }
      novo = novo.filter((s) => vivos.has(s.a));
      if (novo.length > atual().length && JSON.stringify(novo).length > __cnMax) {
        setAviso("Esta página já tem anotações demais. Apague algumas para continuar.");
        return !1;
      }
      setAviso("");
      if (!semHist) {
        st.hist.push(atual());
        st.hist.length > 40 && st.hist.shift();
        setNhist(st.hist.length);
      }
      __cnPut(page.id, map.id, novo);
      return !0;
    };
    let pos = (e) => {
      let r = svgRef.current.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    let apagarEm = (p) => {
      let d = st.des,
        fica = atual().filter((s) => {
          let g = st.geo[s.a];
          if (!g) return !0;
          let k = g.w / s.w,
            pts = __cnDec(s.d),
            q = [(p[0] - g.x) / k, (p[1] - g.y) / k],
            raio = (s.t === "m" ? 12 : 9) / k;
          if (pts.length === 1) return Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) > raio;
          for (let i = 1; i < pts.length; i++) if (__cnDist(q, pts[i - 1], pts[i]) <= raio) return !1;
          return !0;
        });
      if (fica.length === atual().length) return;
      // um gesto de borracha inteiro é um passo só do Desfazer
      gravar(fica, d.jaGuardou);
      d.jaGuardou = !0;
    };
    let down = (e) => {
      st.ult = { t: Date.now(), tipo: e.pointerType };
      let modo = st.dedo;
      if (e.pointerType === "pen" && !modo) {
        // primeira vez que uma caneta aparece: daqui em diante o dedo rola a página
        modo = st.dedo = "r";
        setDedo("r");
        try {
          localStorage.setItem(__cnLSK, "r");
        } catch {}
      }
      if (st.des || (e.pointerType === "touch" && modo === "r") || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault();
      try {
        svgRef.current.setPointerCapture(e.pointerId);
      } catch {}
      let p = pos(e),
        apaga = st.fer === "b" || e.button === 5 || !!(e.buttons & 32);
      st.des = { id: e.pointerId, apaga, fer: st.fer, c: st.cor[st.fer] || 0, pts: [p] };
      setConf(!1);
      if (apaga) apagarEm(p);
      else {
        let v = vivoRef.current;
        v.setAttribute("class", "cn-" + st.des.fer);
        v.setAttribute("stroke", __cnCores[st.des.fer][st.des.c]);
        v.setAttribute("d", __cnPath(st.des.pts));
      }
    };
    let move = (e) => {
      let d = st.des;
      if (!d || d.id !== e.pointerId) return;
      let ev = e.nativeEvent,
        L = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
      for (let x of L.length ? L : [ev]) {
        let p = pos(x),
          u = d.pts[d.pts.length - 1];
        if (Math.hypot(p[0] - u[0], p[1] - u[1]) < 1) continue;
        d.pts.push(p);
        d.apaga && apagarEm(p);
      }
      d.apaga || vivoRef.current.setAttribute("d", __cnPath(d.pts));
    };
    let fim = (e, cancelou) => {
      let d = st.des;
      if (!d || d.id !== e.pointerId) return;
      st.des = null;
      vivoRef.current.setAttribute("d", "");
      if (d.apaga || cancelou) return;
      let pts = d.pts;
      if (d.fer === "m") {
        // marca-texto quase reto vira uma linha reta
        let xs = pts.map((p) => p[0]),
          ys = pts.map((p) => p[1]),
          x0 = Math.min(...xs),
          x1 = Math.max(...xs);
        if (Math.max(...ys) - Math.min(...ys) <= 12 && x1 - x0 >= 24) {
          let y = ys.reduce((s, v) => s + v, 0) / ys.length;
          pts = [
            [x0, y],
            [x1, y],
          ];
        }
      }
      pts = __cnSimp(pts, 0.6);
      st.medir();
      let a = __cnAncora(st.geo, pts),
        g = a && st.geo[a];
      if (!g) return;
      gravar([...atual(), { a, w: Math.round(g.w * 2) / 2, t: d.fer, c: d.c, d: __cnCod(pts.map(([x, y]) => [x - g.x, y - g.y])) }]);
    };
    let desfazer = () => {
      if (!st.hist.length) return;
      gravar(st.hist.pop(), !0);
      setNhist(st.hist.length);
    };
    let trocaDedo = () => {
      let v = dedo === "r" ? "d" : "r";
      setDedo(v);
      try {
        localStorage.setItem(__cnLSK, v);
      } catch {}
    };
    let traco = (s, i) => {
      let g = geo.a[s.a];
      if (!g) return null;
      let k = g.w / s.w;
      return h("path", {
        key: i,
        className: "cn-" + s.t,
        stroke: __cnCores[s.t][s.c] || __cnCores[s.t][0],
        d: __cnPath(__cnDec(s.d)),
        transform: "translate(" + g.x + " " + g.y + ") scale(" + (k > 0 && isFinite(k) ? k : 1) + ")",
      });
    };
    let bt = (id, rot) =>
      h("button", { type: "button", className: fer === id ? "on" : "", "aria-pressed": fer === id, onClick: () => setFer(id) }, rot);
    return h(
      R.Fragment,
      null,
      on
        ? h(
            "div",
            { className: "cn-barra", role: "toolbar", "aria-label": "Anotar com a caneta" },
            h("div", { className: "mp-switch", role: "group", "aria-label": "Ferramenta" }, bt("p", "Caneta"), bt("m", "Marca-texto"), bt("b", "Borracha")),
            fer === "b"
              ? null
              : h(
                  "div",
                  { className: "cn-cores", role: "group", "aria-label": "Cor" },
                  __cnCores[fer].map((c, i) =>
                    h("button", {
                      key: i,
                      type: "button",
                      className: "cn-cor" + (cor[fer] === i ? " on" : ""),
                      style: { background: c },
                      "aria-label": __cnNomes[fer][i],
                      "aria-pressed": cor[fer] === i,
                      title: __cnNomes[fer][i],
                      onClick: () => setCor({ ...cor, [fer]: i }),
                    }),
                  ),
                ),
            h("button", { type: "button", className: "qd-btn", disabled: !nhist, onClick: desfazer }, "Desfazer"),
            conf
              ? h(
                  "span",
                  { className: "qd-conf" },
                  "Apagar todas as anotações desta página? ",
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
            dedo
              ? h(
                  "button",
                  { type: "button", className: "qd-btn", onClick: trocaDedo, title: "Mudar o que o dedo faz" },
                  dedo === "r" ? "Dedo: rola a página" : "Dedo: desenha",
                )
              : null,
            h(
              "button",
              {
                type: "button",
                className: "qd-btn pri",
                onClick: () => {
                  setOn(!1);
                  setConf(!1);
                },
              },
              "Concluir",
            ),
            h(
              "p",
              { className: "meta cn-dica" },
              dedo === "r"
                ? "A caneta escreve e o dedo rola a página."
                : "Escreva por cima do texto. Para rolar a página ou abrir um ramo, toque em Concluir.",
            ),
          )
        : h(
            "div",
            { className: "cn-barra off" },
            h(
              "button",
              {
                type: "button",
                className: "qd-btn",
                onClick: () => {
                  setOn(!0);
                  setOculto(!1);
                },
              },
              "✎ Anotar com a caneta",
            ),
            tr.length
              ? h(
                  "button",
                  { type: "button", className: "text-link", onClick: () => setOculto(!oculto) },
                  oculto ? "Mostrar as anotações" : "Esconder as anotações",
                )
              : null,
          ),
      aviso ? h("p", { className: "understood-error", role: "alert" }, aviso) : null,
      __cnS.err ? h("p", { className: "understood-error", role: "alert" }, __cnS.err) : null,
      h(
        "svg",
        {
          ref: svgRef,
          className: "cn-tela" + (on ? " on" + (dedo === "r" ? "" : " dedo") + (fer === "b" ? " borracha" : "") : "") + (oculto ? " oculto" : ""),
          "aria-hidden": !0,
          onPointerDown: on ? down : void 0,
          onPointerMove: on ? move : void 0,
          onPointerUp: on ? (e) => fim(e, !1) : void 0,
          onPointerCancel: on ? (e) => fim(e, !0) : void 0,
        },
        h("g", { className: "cn-marca" }, tr.map((s, i) => (s.t === "m" ? traco(s, i) : null))),
        h("g", null, tr.map((s, i) => (s.t === "p" ? traco(s, i) : null))),
        h("path", { ref: vivoRef, d: "" }),
      ),
    );
  }
