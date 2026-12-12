  // Caneta (módulo 42): na aba Explicações de uma página de mapa, o aluno escreve e marca por cima do texto, com a
  // caneta do tablet, o dedo ou o mouse. Ferramentas: caneta, lápis (a espessura acompanha a pressão da caneta),
  // marca-texto, rabisco (não é guardado: some sozinho depois de alguns segundos) e borracha (apaga o traço inteiro).
  // Coleção "tinta", um documento por página de mapa (mesmo id da página): { mid, up, tr: [traço] }.
  // Traço: { a, w, t, c, d, e, o, k, p }
  //   a  âncora, o bloco de texto da aba Explicações mais perto do traço: "h-" título do ramo, "x-" explicação do
  //      ramo, "e-" exemplo do ramo (+ id do ramo); "a-" afirmação, "s-" explicação da afirmação, "g-" exemplo da
  //      afirmação (+ id da afirmação). O traço fica preso a esse bloco e anda junto quando entra texto novo antes
  //      dele. Traços antigos, feitos quando a caneta ficava na aba Ramos, têm "r-" + id do ramo ou "i-" + id da
  //      afirmação: continuam valendo e são desenhados no título e na afirmação (__cnMede);
  //   w  largura da âncora quando o traço foi feito: em outra largura de tela o traço é desenhado na mesma proporção;
  //   t  "p" caneta, "l" lápis ou "m" marca-texto; c  índice da cor em __cnCores[t]; k  cor escolhida fora da lista
  //      ("#rrggbb");
  //   e  espessura em pixels e o  opacidade (marca-texto e lápis); sem eles valem os de __cnPad;
  //   p  só no lápis feito com caneta que sente pressão: um algarismo de 1 a 9 por ponto (a força naquele ponto);
  //   d  pontos a partir do canto da âncora, em meios pixels, cada um como diferença do anterior: "x y dx dy dx dy".
  // Traço de bloco que não existe mais (ramo ou afirmação excluídos, explicação apagada) sai na próxima gravação.
  // O documento não passa de __cnMax.
  var __cnS = { docs: {}, pend: {}, ready: !1, loaded: !1, listeners: new Set(), err: "" };
  // cores novas entram no fim: os traços guardam o índice
  var __cnCores = {
    p: ["#22262a", "#1d4fd8", "#d02f2f", "#1f8a4c", "#7a3fc4", "#e07a10"],
    l: ["#4b5057", "#1d4fd8", "#d02f2f", "#1f8a4c", "#7a3fc4", "#e07a10"],
    r: ["#d02f2f", "#1d4fd8", "#22262a", "#1f8a4c", "#7a3fc4", "#e07a10"],
    m: ["#ffe14d", "#9be58a", "#ff9ec4", "#8fd3ff", "#ffb86b", "#cbb2ff"],
  };
  var __cnNomes = {
    p: ["Preto", "Azul", "Vermelho", "Verde", "Roxo", "Laranja"],
    l: ["Grafite", "Azul", "Vermelho", "Verde", "Roxo", "Laranja"],
    r: ["Vermelho", "Azul", "Preto", "Verde", "Roxo", "Laranja"],
    m: ["Amarelo", "Verde", "Rosa", "Azul", "Laranja", "Lilás"],
  };
  // Ajustes de cada ferramenta, guardados por aparelho em __cnCfK. reta: marca-texto quase reto vira linha reta,
  // encaixada na linha de texto e nas palavras que cobre (__cnGrifo);
  // pr: o lápis engrossa e afina com a pressão da caneta; s: segundos até o rabisco sumir; b.e é o raio da borracha.
  var __cnPad = {
    p: { e: 2.2, c: 0, k: "" },
    l: { e: 2.6, o: 0.8, c: 0, k: "", pr: !0 },
    m: { e: 18, o: 0.5, c: 0, k: "", reta: !0 },
    r: { e: 3, c: 0, k: "", s: 5 },
    b: { e: 9 },
  };
  // [mínimo, máximo, passo]
  var __cnLim = {
    p: { e: [0.8, 10, 0.2] },
    l: { e: [1, 8, 0.2], o: [0.3, 1, 0.05] },
    m: { e: [6, 32, 1], o: [0.15, 0.9, 0.05] },
    r: { e: [1, 10, 0.2], s: [2, 30, 1] },
    b: { e: [4, 30, 1] },
  };
  var __cnCfK = "audis:cn-ajustes";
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
  function __cnHex(k) {
    return typeof k == "string" && /^#[0-9a-f]{6}$/i.test(k);
  }
  function __cnCor(t, s) {
    return __cnHex(s.k) ? s.k : __cnCores[t][s.c] || __cnCores[t][0];
  }
  function __cnNum(v, lim, pad) {
    v = Number(v);
    return isFinite(v) && v > 0 ? Math.max(lim[0], Math.min(lim[1], v)) : pad;
  }
  function __cnCfg(v) {
    let o = {};
    for (let t of ["p", "l", "m", "r", "b"]) {
      let x = (v && typeof v == "object" && v[t]) || {},
        d = __cnPad[t];
      o[t] = { ...d, e: __cnNum(x.e, __cnLim[t].e, d.e) };
      if (t === "b") continue;
      o[t].c = __cnCores[t][x.c] ? x.c : 0;
      o[t].k = __cnHex(x.k) ? x.k : "";
      __cnLim[t].o && (o[t].o = __cnNum(x.o, __cnLim[t].o, d.o));
      t === "m" && (o[t].reta = x.reta !== !1);
      t === "l" && (o[t].pr = x.pr !== !1);
      t === "r" && (o[t].s = __cnNum(x.s, __cnLim.r.s, d.s));
    }
    return o;
  }
  function __cnOk(s) {
    return !!s && typeof s.a == "string" && typeof s.d == "string" && /^-?\d+( -?\d+)+$/.test(s.d) && s.w > 0 && (s.t === "p" || s.t === "m" || s.t === "l");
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
  // espessura em cada ponto do lápis: prs é a força (0 a 1) de cada ponto, alisada com os vizinhos
  function __cnLarg(prs, e) {
    return prs.map((v, i) => {
      let a = prs[i - 1] ?? v,
        b = prs[i + 1] ?? v;
      return e * (0.3 + 0.7 * Math.max(0.05, Math.min(1, (a + 2 * v + b) / 4)));
    });
  }
  // contorno de um traço de espessura variável (ws: espessura em cada ponto), para pintar por dentro
  function __cnFita(pts, ws) {
    let n = pts.length;
    if (n < 2) {
      let r = Math.max(0.3, ws[0] / 2),
        x = pts[0][0],
        y = pts[0][1];
      return "M" + (x - r) + " " + y + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " + -2 * r + " 0Z";
    }
    let E = [],
      D = [];
    for (let i = 0; i < n; i++) {
      let a = pts[Math.max(i - 1, 0)],
        b = pts[Math.min(i + 1, n - 1)],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy) || 1,
        w = ws[i] / 2;
      E.push([pts[i][0] - (dy / l) * w, pts[i][1] + (dx / l) * w]);
      D.push([pts[i][0] + (dy / l) * w, pts[i][1] - (dx / l) * w]);
    }
    return __cnPath(E) + "L" + __cnPath(D.reverse()).slice(1) + "Z";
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
  // âncora mais perto do meio do traço ("r-" e "i-" são só dos traços antigos)
  function __cnAncora(geo, pts) {
    let xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]),
      cx = (Math.min(...xs) + Math.max(...xs)) / 2,
      cy = (Math.min(...ys) + Math.max(...ys)) / 2,
      fora = (v, a, b) => (v < a ? a - v : v > b ? v - b : 0),
      melhor = null,
      md = Infinity;
    for (let [id, g] of Object.entries(geo)) {
      if (!(g.w > 0) || id[0] === "r" || id[0] === "i") continue;
      let d = fora(cy, g.y, g.y + g.h) + fora(cx, g.x, g.x + g.w) * 0.01;
      d < md && ((md = d), (melhor = id));
    }
    return melhor;
  }
  // onde está cada âncora dentro da caixa da aba Explicações (ids "mx-" do módulo 41)
  function __cnMede(box) {
    let r = box.getBoundingClientRect(),
      a = {},
      G = (q) => ({ x: q.left - r.left, y: q.top - r.top, w: q.width, h: q.height });
    for (let el of box.querySelectorAll('[id^="mx-"]')) {
      let m = /^mx-([hxeisg])-(.+)$/.exec(el.id);
      if (!m) continue;
      let q = el.getBoundingClientRect();
      if (m[1] === "h") {
        a["h-" + m[2]] = G(q);
        // traço antigo: era preso à etiqueta com o nome do ramo; aqui vale o texto do título
        let rg = document.createRange();
        // só o nome do ramo, sem a etiqueta de incidência que vem depois dele
        rg.selectNodeContents(el.firstChild?.nodeType === 3 ? el.firstChild : el);
        let t = rg.getBoundingClientRect();
        t.width > 0 && (a["r-" + m[2]] = G(t));
      } else if (m[1] === "i") {
        let li = (el.closest("li") || el).getBoundingClientRect(),
          g = { x: li.left - r.left, y: li.top - r.top, w: li.width, h: q.bottom - li.top };
        a["a-" + m[2]] = g;
        // traço antigo: a afirmação da aba Ramos tinha 6 px a mais à esquerda, 8 à direita e 4 em cima
        a["i-" + m[2]] = { x: g.x - 6, y: g.y - 4, w: g.w + 14, h: g.h + 8 };
      } else a[m[1] + "-" + m[2]] = G(q);
    }
    return a;
  }
  // âncoras que existem na página: as dos blocos à vista na aba Explicações e as dos traços antigos
  function __cnVivos(page) {
    let v = new Set();
    for (let b of page.ramos) {
      let n = __rrNota(page, b);
      v.add("h-" + b.id).add("r-" + b.id);
      n.s && v.add("x-" + b.id);
      n.e && v.add("e-" + b.id);
      for (let x of b.itens) {
        let m = __rrNota(page, b, x);
        v.add("a-" + x.id).add("i-" + x.id);
        m.s && v.add("s-" + x.id);
        m.e && v.add("g-" + x.id);
      }
    }
    return v;
  }
  // elemento da aba Explicações que corresponde a uma âncora nova ("a-" é o texto da afirmação, id "mx-i-")
  function __cnEl(a) {
    return document.getElementById("mx-" + (a[0] === "a" ? "i" : a[0]) + a.slice(1));
  }
  // caixas, na tela, das palavras de um bloco de texto (sem o selo, a etiqueta "EXEMPLO" e a incidência)
  function __cnPalavras(el) {
    let o = [],
      w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT),
      r = document.createRange(),
      n;
    while ((n = w.nextNode())) {
      if (n.parentElement?.closest("button, .mm-mark, .small-label, .in-tag, .in-x")) continue;
      let re = /\S+/g,
        m;
      while ((m = re.exec(n.data))) {
        r.setStart(n, m.index);
        r.setEnd(n, m.index + m[0].length);
        for (let q of r.getClientRects()) q.width > 0 && o.push(q);
      }
    }
    return o;
  }
  // Encaixa um grifo reto (de x0 a x1, na altura y, medidos a partir de box) no texto de el: fica no meio da linha
  // de texto mais perto e vai do começo da primeira à ponta da última palavra coberta. Sem texto por perto, null.
  function __cnGrifo(el, box, x0, x1, y) {
    let P = __cnPalavras(el)
      .map((q) => ({ l: q.left - box.left, r: q.right - box.left, t: q.top - box.top, b: q.bottom - box.top }))
      .filter((w) => w.r > x0 && w.l < x1);
    if (!P.length) return null;
    let meio = (w) => (w.t + w.b) / 2,
      ref = P.reduce((a, w) => (Math.abs(meio(w) - y) < Math.abs(meio(a) - y) ? w : a));
    if (Math.abs(meio(ref) - y) > ref.b - ref.t) return null;
    let sel = P.filter(
      (w) => Math.abs(meio(w) - meio(ref)) < (ref.b - ref.t) / 2 && Math.min(w.r, x1) - Math.max(w.l, x0) >= 0.35 * (w.r - w.l),
    );
    if (!sel.length) return null;
    return {
      x0: Math.min(...sel.map((w) => w.l)) - 1.5,
      x1: Math.max(...sel.map((w) => w.r)) + 1.5,
      y: (Math.min(...sel.map((w) => w.t)) + Math.max(...sel.map((w) => w.b))) / 2,
    };
  }
  function __CN({ map, page }) {
    let h = __rdR.createElement,
      R = __rdR;
    __cnUse();
    // ligada ou não e a ferramenta em uso valem para as outras páginas enquanto o app está aberto
    let [on, setOn0] = R.useState(!!__cnS.on),
      [fer, setFer0] = R.useState(__cnS.fer || "p"),
      setOn = (v) => setOn0((__cnS.on = v)),
      setFer = (v) => setFer0((__cnS.fer = v)),
      [cf, setCf] = R.useState(() => {
        try {
          return __cnCfg(JSON.parse(localStorage.getItem(__cnCfK) || "null"));
        } catch {
          return __cnCfg(null);
        }
      }),
      [aj, setAj] = R.useState(!1),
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
      // o marca-texto é desenhado numa camada atrás do texto
      vivoMRef = R.useRef(null),
      // os rabiscos que somem entram aqui direto, sem passar pelo React nem pelo banco
      tempRef = R.useRef(null),
      st = R.useRef({ hist: [], des: null, ult: { t: 0, tipo: "" } }).current,
      tr = __cnS.docs[page.id] || [],
      atual = () => __cnS.docs[page.id] || [];
    st.fer = fer;
    st.cf = cf;
    st.dedo = dedo;
    st.geo = geo.a;
    st.on = on;
    let medir = () => {
      let svg = svgRef.current,
        box = svg?.parentElement;
      if (!box) return;
      let a = __cnMede(box),
        k = "";
      for (let [id, g] of Object.entries(a))
        k += id + ":" + Math.round(g.x * 2) + "," + Math.round(g.y * 2) + "," + Math.round(g.w * 2) + "," + Math.round(g.h * 2) + "|";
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
      let vivos = __cnVivos(page);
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
      return [e.clientX - r.left, e.clientY - r.top, e.pressure > 0 ? e.pressure : 0.02];
    };
    // desenha o traço que está sendo feito
    let pinta = (d) =>
      d.v.setAttribute("d", d.pr ? __cnFita(d.pts, __cnLarg(d.pts.map((p) => p[2]), d.cf.e)) : __cnPath(d.pts));
    let apagarEm = (p) => {
      let d = st.des,
        fica = atual().filter((s) => {
          let g = st.geo[s.a];
          if (!g) return !0;
          let k = g.w / s.w,
            pts = __cnDec(s.d),
            q = [(p[0] - g.x) / k, (p[1] - g.y) / k],
            raio = (st.cf.b.e + (s.e || __cnPad[s.t].e) / 2) / k;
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
      st.des = { id: e.pointerId, apaga, fer: st.fer, cf: st.cf[st.fer], pts: [p] };
      // lápis com caneta que sente pressão: a espessura acompanha a força
      st.des.pr = !apaga && st.fer === "l" && st.des.cf.pr && e.pointerType === "pen";
      setConf(!1);
      if (apaga) apagarEm(p);
      else {
        let v = (st.des.v = (st.des.fer === "m" ? vivoMRef : vivoRef).current);
        v.setAttribute("class", "cn-" + st.des.fer);
        v.setAttribute("stroke", __cnCor(st.des.fer, st.des.cf));
        v.style.strokeWidth = st.des.pr ? 0.6 : st.des.cf.e;
        v.style.fill = st.des.pr ? __cnCor("l", st.des.cf) : "";
        v.style.opacity = st.des.cf.o || 1;
        pinta(st.des);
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
      d.apaga || pinta(d);
    };
    let fim = (e, cancelou) => {
      let d = st.des;
      if (!d || d.id !== e.pointerId) return;
      st.des = null;
      d.v?.setAttribute("d", "");
      if (d.apaga || cancelou) return;
      let pts = d.pts,
        reto = null;
      if (d.fer === "m" && d.cf.reta) {
        // marca-texto quase reto vira uma linha reta
        let xs = pts.map((p) => p[0]),
          ys = pts.map((p) => p[1]),
          x0 = Math.min(...xs),
          x1 = Math.max(...xs);
        if (Math.max(...ys) - Math.min(...ys) <= 16 && x1 - x0 >= 12) {
          reto = { x0, x1, y: ys.reduce((s, v) => s + v, 0) / ys.length };
          pts = [
            [x0, reto.y],
            [x1, reto.y],
          ];
        }
      }
      pts = __cnSimp(pts, d.pr ? 0.4 : 0.6);
      if (d.fer === "r") {
        // rabisco: fica na tela pelo tempo escolhido e some; nada é guardado
        let el = document.createElementNS("http://www.w3.org/2000/svg", "path");
        el.setAttribute("class", "cn-r");
        el.setAttribute("stroke", __cnCor("r", d.cf));
        el.style.strokeWidth = d.cf.e;
        el.setAttribute("d", __cnPath(pts));
        tempRef.current?.appendChild(el);
        setTimeout(() => {
          el.style.opacity = 0;
          setTimeout(() => el.remove(), 900);
        }, d.cf.s * 1e3);
        return;
      }
      st.medir();
      let a = __cnAncora(st.geo, pts),
        g = a && st.geo[a];
      if (!g) return;
      if (reto) {
        // e encaixa na linha de texto e nas palavras cobertas
        let el = __cnEl(a),
          k = el && __cnGrifo(el, svgRef.current.getBoundingClientRect(), reto.x0, reto.x1, reto.y);
        k &&
          (pts = [
            [k.x0, k.y],
            [k.x1, k.y],
          ]);
      }
      gravar([
        ...atual(),
        {
          a,
          w: Math.round(g.w * 2) / 2,
          t: d.fer,
          c: d.cf.c,
          ...(d.cf.k ? { k: d.cf.k } : {}),
          e: d.cf.e,
          ...(d.cf.o ? { o: d.cf.o } : {}),
          ...(d.pr ? { p: pts.map((q) => Math.max(1, Math.min(9, Math.round(q[2] * 9)))).join("") } : {}),
          d: __cnCod(pts.map(([x, y]) => [x - g.x, y - g.y])),
        },
      ]);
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
      let k = g.w / s.w,
        pts = __cnDec(s.d),
        e = __cnNum(s.e, [0.3, 60], __cnPad[s.t].e),
        cor = __cnCor(s.t, s),
        // lápis com pressão: pintado por dentro, com a espessura de cada ponto
        fita = s.t === "l" && typeof s.p == "string" && s.p.length === pts.length && /^[1-9]+$/.test(s.p);
      return h("path", {
        key: i,
        className: "cn-" + s.t,
        stroke: cor,
        style: {
          strokeWidth: fita ? 0.6 : e,
          ...(fita ? { fill: cor } : {}),
          ...(s.t === "p" ? {} : { opacity: __cnNum(s.o, [0.05, 1], __cnPad[s.t].o) }),
        },
        d: fita ? __cnFita(pts, __cnLarg([...s.p].map((v) => v / 9), e)) : __cnPath(pts),
        transform: "translate(" + g.x + " " + g.y + ") scale(" + (k > 0 && isFinite(k) ? k : 1) + ")",
      });
    };
    let ajusta = (t, v) => {
      let n = __cnCfg({ ...cf, [t]: { ...cf[t], ...v } });
      setCf(n);
      try {
        localStorage.setItem(__cnCfK, JSON.stringify(n));
      } catch {}
    };
    let regua = (rot, campo, fmt) => {
      let [min, max, step] = __cnLim[fer][campo];
      return h(
        "label",
        { className: "cn-ctl" },
        h("span", null, rot),
        h("input", {
          type: "range",
          min,
          max,
          step,
          value: cf[fer][campo],
          onChange: (e) => ajusta(fer, { [campo]: Number(e.target.value) }),
        }),
        h("output", null, fmt(cf[fer][campo])),
      );
    };
    let px = (v) => String(Math.round(v * 10) / 10).replace(".", ",") + " px";
    let bt = (id, rot) =>
      h("button", { type: "button", className: fer === id ? "on" : "", "aria-pressed": fer === id, onClick: () => setFer(id) }, rot);
    return h(
      R.Fragment,
      null,
      on
        ? h(
            "div",
            { className: "cn-barra", role: "toolbar", "aria-label": "Anotar com a caneta" },
            h("div", { className: "mp-switch", role: "group", "aria-label": "Ferramenta" }, bt("p", "Caneta"), bt("l", "Lápis"), bt("m", "Marca-texto"), bt("r", "Rabisco"), bt("b", "Borracha")),
            fer === "b"
              ? null
              : h(
                  "div",
                  { className: "cn-cores", role: "group", "aria-label": "Cor" },
                  __cnCores[fer].map((c, i) =>
                    h("button", {
                      key: i,
                      type: "button",
                      className: "cn-cor" + (!cf[fer].k && cf[fer].c === i ? " on" : ""),
                      style: { background: c },
                      "aria-label": __cnNomes[fer][i],
                      "aria-pressed": !cf[fer].k && cf[fer].c === i,
                      title: __cnNomes[fer][i],
                      onClick: () => ajusta(fer, { c: i, k: "" }),
                    }),
                  ),
                  h(
                    "label",
                    { className: "cn-cor cn-livre" + (cf[fer].k ? " on" : ""), title: "Outra cor", style: cf[fer].k ? { background: cf[fer].k } : null },
                    h("input", {
                      type: "color",
                      value: __cnCor(fer, cf[fer]),
                      "aria-label": "Outra cor",
                      onChange: (e) => ajusta(fer, { k: e.target.value }),
                    }),
                  ),
                ),
            h(
              "button",
              { type: "button", className: "qd-btn" + (aj ? " cn-aberto" : ""), "aria-expanded": aj, onClick: () => setAj(!aj) },
              "Ajustes " + (aj ? "▴" : "▾"),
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
            aj
              ? h(
                  "div",
                  { className: "cn-ajustes" },
                  fer === "b"
                    ? regua("Tamanho da borracha", "e", px)
                    : h(
                        R.Fragment,
                        null,
                        regua("Espessura", "e", px),
                        fer === "m" || fer === "l" ? regua("Opacidade", "o", (v) => Math.round(v * 100) + "%") : null,
                        fer === "r" ? regua("Some em", "s", (v) => v + " s") : null,
                        fer === "l"
                          ? h(
                              "label",
                              { className: "cn-ctl cn-chk" },
                              h("input", { type: "checkbox", checked: cf.l.pr, onChange: (e) => ajusta("l", { pr: e.target.checked }) }),
                              "Sentir a pressão da caneta",
                            )
                          : null,
                        fer === "m"
                          ? h(
                              "label",
                              { className: "cn-ctl cn-chk" },
                              h("input", { type: "checkbox", checked: cf.m.reta, onChange: (e) => ajusta("m", { reta: e.target.checked }) }),
                              "Alinhar ao texto",
                            )
                          : null,
                        h(
                          "svg",
                          { className: "cn-amostra", viewBox: "0 0 90 36", "aria-hidden": !0 },
                          fer === "m" ? null : h("text", { x: 45, y: 24, textAnchor: "middle" }, "Texto"),
                          h("path", {
                            d: fer === "m" ? "M22 19L68 19" : "M8 26Q20 10 32 22T56 20T82 12",
                            className: "cn-" + fer,
                            stroke: __cnCor(fer, cf[fer]),
                            style: { strokeWidth: cf[fer].e, opacity: cf[fer].o || 1 },
                          }),
                          fer === "m" ? h("text", { x: 45, y: 24, textAnchor: "middle" }, "Texto") : null,
                        ),
                      ),
                  h("button", { type: "button", className: "text-link", onClick: () => ajusta(fer, __cnPad[fer]) }, "Voltar ao padrão"),
                )
              : null,
            h(
              "p",
              { className: "meta cn-dica" },
              (fer === "r" ? "O rabisco não é guardado: some sozinho em " + cf.r.s + " segundos. " : "") +
                (dedo === "r"
                  ? "A caneta escreve e o dedo rola a página."
                  : "Escreva por cima do texto. Para rolar a página, toque em Concluir."),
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
        { className: "cn-fundo" + (oculto ? " oculto" : ""), "aria-hidden": !0 },
        tr.map((s, i) => (s.t === "m" ? traco(s, i) : null)),
        h("path", { ref: vivoMRef, d: "" }),
      ),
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
        h("g", null, tr.map((s, i) => (s.t === "m" ? null : traco(s, i)))),
        h("g", { ref: tempRef }),
        h("path", { ref: vivoRef, d: "" }),
      ),
    );
  }
