  // Página do mapa estudada e revisada: na tela do mapa, o aluno marca cada página como estudada e cada dia em que a revisou.
  // Guarda na própria página (`pags[]` do documento do mapa, coleção `mapas`, módulo 29):
  //   est: "AAAA-MM-DD"  dia em que marcou a página como estudada ("" ou ausente: não estudada)
  //   rev: ["AAAA-MM-DD", ...]  dias em que marcou revisão (um por dia, em ordem)
  // A primeira versão guardava `est` e `rev` no mapa inteiro; esses campos não contam mais e somem na próxima marcação.
  // Mostra o andamento em gráfico na tela Mapas (__MEGrafico + __MESemanas) e no Edital (módulo 34), onde contam as
  // páginas dos mapas ligados aos assuntos (__ciMapaDe).
  // Estados de uma página: "r" revisada, "e" estudada sem revisão, "n" ainda não estudada.
  function __meRev(p) {
    return Array.isArray(p?.rev) ? p.rev.filter((x) => typeof x == "string" && /^\d{4}-\d\d-\d\d$/.test(x)) : [];
  }
  function __meEst(p) {
    return typeof p?.est == "string" && /^\d{4}-\d\d-\d\d$/.test(p.est) ? p.est : "";
  }
  function __meEstado(p) {
    return __meRev(p).length ? "r" : __meEst(p) ? "e" : "n";
  }
  function __meConta(estados) {
    let c = { r: 0, e: 0, n: 0, t: estados.length };
    for (let s of estados) c[s]++;
    return c;
  }
  function __meSoma(lista) {
    let c = { r: 0, e: 0, n: 0, t: 0 };
    for (let x of lista) for (let k in c) c[k] += x[k];
    return c;
  }
  function __meContaMapa(m) {
    return __meConta((m?.pags || []).map(__meEstado));
  }
  // muda uma página e tira do mapa os campos antigos do mapa inteiro
  function __meMudaPag(mapId, pid, fn) {
    return __mpUpd(mapId, (m) => {
      let { est, rev, ...resto } = m;
      return { ...resto, pags: resto.pags.map((p) => (p.id === pid ? fn(p) : p)) };
    });
  }
  function __meMarcarEst(map, page) {
    let rev = __meRev(page);
    if (__meEst(page)) {
      if (
        rev.length &&
        !confirm(
          `Tirar a marca de estudada também apaga ${rev.length === 1 ? "a revisão marcada" : `as ${rev.length} revisões marcadas`} nesta página. Continuar?`,
        )
      )
        return;
      __meMudaPag(map.id, page.id, (p) => ({ ...p, est: "", rev: [] }));
    } else __meMudaPag(map.id, page.id, (p) => ({ ...p, est: ot(new Date()) }));
  }
  // Revisão vale para o dia de hoje: marcar de novo no mesmo dia desfaz. Revisar marca a página como estudada, se ainda não estava.
  function __meMarcarRev(map, page) {
    let hoje = ot(new Date());
    __meMudaPag(map.id, page.id, (p) => {
      let rev = __meRev(p),
        tem = rev.includes(hoje);
      rev = tem ? rev.filter((d) => d !== hoje) : [...rev, hoje].sort().slice(-400);
      return { ...p, est: __meEst(p) || hoje, rev };
    });
  }
  // Botões da página aberta.
  function __MEMarcar({ map, page }) {
    let h = __rdR.createElement,
      hoje = ot(new Date()),
      est = __meEst(page),
      rev = __meRev(page),
      revHoje = rev.includes(hoje),
      ult = rev.filter((d) => d !== hoje).slice(-1)[0] || "";
    return h(
      "div",
      { className: "me-marcar", role: "group", "aria-label": "Andamento desta página" },
      h(
        "button",
        { type: "button", className: "me-tg" + (est ? " on" : ""), "aria-pressed": !!est, onClick: () => __meMarcarEst(map, page) },
        h("i", { "aria-hidden": !0 }),
        est ? (est === hoje ? "Página estudada hoje" : `Página estudada em ${__mpBR(est)}`) : "Marcar página como estudada",
      ),
      h(
        "button",
        { type: "button", className: "me-tg" + (revHoje ? " on" : ""), "aria-pressed": revHoje, onClick: () => __meMarcarRev(map, page) },
        h("i", { "aria-hidden": !0 }),
        revHoje ? "Revisada hoje" : "Marcar revisão de hoje",
      ),
      rev.length
        ? h(
            "span",
            { className: "meta" },
            rev.length === 1 ? "1 revisão" : `${rev.length} revisões`,
            ult ? ` · a anterior em ${__mpBR(ult)}` : "",
          )
        : null,
    );
  }
  // Marca discreta na aba da página.
  function __MEAba({ page }) {
    let s = __meEstado(page),
      t = s === "r" ? "revisada" : "estudada";
    return s === "n" ? null : __rdR.createElement("i", { className: "me-aba " + s, title: t, "aria-label": t });
  }
  // Resumo do mapa inteiro, no cabeçalho da tela do mapa.
  function __MEResumo({ map }) {
    let h = __rdR.createElement,
      c = __meContaMapa(map);
    if (!c.t) return null;
    return h(
      "div",
      { className: "me-resumo" },
      h(
        "span",
        { className: "me-fina", "aria-hidden": !0 },
        __meOrdem.filter((k) => c[k]).map((k) => h("span", { key: k, className: "me-p " + k, style: { flexGrow: c[k] } })),
      ),
      h("span", { className: "meta" }, __meRotulo(map) || (c.t === 1 ? "Página ainda não estudada" : `Nenhuma das ${c.t} páginas estudada ainda`)),
    );
  }
  // Texto curto do andamento das páginas de um mapa, para cartões e quadros do edital.
  function __meRotulo(m) {
    let c = __meContaMapa(m),
      f = c.r + c.e;
    if (!f) return "";
    if (c.t === 1) return c.r ? "página revisada" : "página estudada";
    return `${f} de ${c.t} páginas estudadas` + (c.r ? ` · ${c.r === 1 ? "1 revisada" : `${c.r} revisadas`}` : "");
  }

  let __meNomes = { r: "revisada", e: "estudada, sem revisão", n: "não estudada" },
    __meOrdem = ["r", "e", "n"];
  function __mePct(v, t) {
    return t ? Math.round((v * 100) / t) : 0;
  }
  // Barra alta: um todo dividido em partes, na ordem revisada › estudada › não estudada.
  function __MEBarra({ c }) {
    let h = __rdR.createElement,
      partes = __meOrdem.filter((k) => c[k]),
      nome = __meOrdem.map((k) => `${__meNomes[k]}: ${c[k]} (${__mePct(c[k], c.t)}%)`).join(", ");
    return h(
      "div",
      { className: "me-barra", role: "img", "aria-label": `${c.t} páginas. ${nome}.` },
      partes.map((k) =>
        h(
          "span",
          { key: k, className: "me-p " + k, style: { flexGrow: c[k] }, tabIndex: 0, "aria-label": `${__meNomes[k]}: ${c[k]}` },
          (c[k] / c.t) * 100 >= 9 ? h("b", null, __mePct(c[k], c.t), "%") : null,
          h("span", { className: "me-tip", role: "tooltip" }, h("b", null, __meNomes[k]), ` ${c[k]} de ${c.t} páginas (${__mePct(c[k], c.t)}%)`),
        ),
      ),
    );
  }
  // titulo: rótulo da seção; c: contagem geral de páginas; linhas: [{ id, nome, cor?, c }];
  // nota: texto abaixo da barra; dobrar: as linhas por disciplina ficam fechadas em "Ver por disciplina".
  function __MEGrafico({ titulo, c, linhas, nota, dobrar, children }) {
    let h = __rdR.createElement,
      feitas = c.r + c.e;
    if (!c.t)
      return nota
        ? h("section", { className: "me-graf" }, h("span", { className: "small-label" }, titulo), h("p", { className: "meta me-nota" }, nota))
        : null;
    return h(
      "section",
      { className: "me-graf" },
      h("span", { className: "small-label" }, titulo),
      h(
        "div",
        { className: "me-nums" },
        h("div", null, h("b", null, feitas, h("small", null, ` de ${c.t}`)), h("span", null, "páginas de mapa estudadas")),
        h("div", null, h("b", null, c.r), h("span", null, c.r === 1 ? "página revisada" : "páginas revisadas")),
      ),
      h(__MEBarra, { c }),
      h(
        "div",
        { className: "me-leg" },
        __meOrdem.map((k) => h("span", { key: k }, h("i", { className: k }), __meNomes[k])),
      ),
      nota ? h("p", { className: "meta me-nota" }, nota) : null,
      linhas.length > 1
        ? h(
            dobrar ? "details" : "div",
            { className: "me-linhas-w" },
            dobrar ? h("summary", null, "Ver por disciplina") : null,
            h(
              "div",
              { className: "me-linhas" },
              linhas.map((l) =>
                h(
                  "div",
                  { key: l.id, className: "me-linha" },
                  h("span", { className: "me-ln", style: l.cor ? { "--ci": l.cor } : null }, l.cor ? h("i", null) : null, l.nome),
                  h(
                    "span",
                    {
                      className: "me-fina",
                      role: "img",
                      tabIndex: 0,
                      "aria-label":
                        `${l.nome}: ` + (l.c.t ? __meOrdem.map((k) => `${__meNomes[k]} ${l.c[k]}`).join(", ") : "sem páginas de mapa"),
                    },
                    l.c.t
                      ? __meOrdem.filter((k) => l.c[k]).map((k) => h("span", { key: k, className: "me-p " + k, style: { flexGrow: l.c[k] } }))
                      : h("span", { className: "me-p s", style: { flexGrow: 1 } }),
                    h(
                      "span",
                      { className: "me-tip", role: "tooltip" },
                      h("b", null, l.nome),
                      l.c.t
                        ? __meOrdem.map((k) => h("span", { key: k }, h("i", { className: k }), `${__meNomes[k]}: ${l.c[k]}`))
                        : h("span", null, "sem páginas de mapa"),
                    ),
                  ),
                  h("span", { className: "me-lv", title: `páginas estudadas de ${l.c.t}` }, l.c.r + l.c.e, "/", l.c.t),
                ),
              ),
            ),
          )
        : null,
      children,
      h(
        "details",
        { className: "me-tab" },
        h("summary", null, "Ver em tabela"),
        h(
          "div",
          { className: "me-tab-w" },
          h(
            "table",
            null,
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                h("th", null, "Disciplina"),
                __meOrdem.map((k) => h("th", { key: k }, __meNomes[k])),
                h("th", null, "Páginas"),
              ),
            ),
            h(
              "tbody",
              null,
              linhas.map((l) =>
                h(
                  "tr",
                  { key: l.id },
                  h("td", null, l.nome),
                  __meOrdem.map((k) => h("td", { key: k }, l.c[k])),
                  h("td", null, l.c.t),
                ),
              ),
              linhas.length > 1
                ? h(
                    "tr",
                    { className: "tot" },
                    h("td", null, "Total"),
                    __meOrdem.map((k) => h("td", { key: k }, c[k])),
                    h("td", null, c.t),
                  )
                : null,
            ),
          ),
        ),
      ),
    );
  }
  // Segunda-feira da semana de uma data AAAA-MM-DD.
  function __meSemana(d) {
    let x = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return ot(x);
  }
  // Colunas das últimas 8 semanas: páginas marcadas como estudadas e revisões marcadas em cada semana.
  function __MESemanas({ maps }) {
    let h = __rdR.createElement,
      atual = __meSemana(ot(new Date())),
      sem = [];
    for (let i = 7; i >= 0; i--) {
      let x = new Date(+atual.slice(0, 4), +atual.slice(5, 7) - 1, +atual.slice(8, 10) - i * 7);
      sem.push({ d: ot(x), e: 0, r: 0 });
    }
    let por = new Map(sem.map((s) => [s.d, s]));
    for (let m of maps)
      for (let p of m.pags) {
        let e = __meEst(p);
        e && por.has(__meSemana(e)) && por.get(__meSemana(e)).e++;
        for (let r of __meRev(p)) por.has(__meSemana(r)) && por.get(__meSemana(r)).r++;
      }
    let max = Math.max(...sem.map((s) => s.e + s.r)),
      teto = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
    if (!max)
      return h("p", { className: "meta me-sem-v" }, "Nas últimas 8 semanas você ainda não marcou páginas como estudadas nem revisões.");
    return h(
      "div",
      { className: "me-sem" },
      h("span", { className: "me-sem-t" }, "Últimas 8 semanas"),
      h(
        "div",
        { className: "me-sem-g" },
        h("span", { className: "me-eixo", "aria-hidden": !0 }, h("span", null, teto), h("span", null, teto / 2), h("span", null, 0)),
        h(
          "div",
          { className: "me-cols" },
          sem.map((s, i) =>
            h(
              "div",
              {
                key: s.d,
                className: "me-col",
                tabIndex: 0,
                "aria-label": `Semana de ${__mpBR(s.d)}: ${s.e} ${s.e === 1 ? "página estudada" : "páginas estudadas"}, ${s.r} ${s.r === 1 ? "revisão" : "revisões"}`,
              },
              h(
                "div",
                { className: "me-col-a" },
                s.e + s.r
                  ? h(
                      "div",
                      { className: "me-pilha", style: { height: ((s.e + s.r) / teto) * 100 + "%" } },
                      h("small", null, s.e + s.r),
                      s.r ? h("span", { className: "me-p r", style: { flexGrow: s.r } }) : null,
                      s.e ? h("span", { className: "me-p e", style: { flexGrow: s.e } }) : null,
                    )
                  : null,
              ),
              h("span", { className: "me-col-x" }, i === 7 ? "esta" : __mpBR(s.d)),
              h(
                "span",
                { className: "me-tip", role: "tooltip" },
                h("b", null, i === 7 ? "Esta semana" : `Semana de ${__mpBR(s.d)}`),
                h("span", null, h("i", { className: "e" }), `páginas estudadas: ${s.e}`),
                h("span", null, h("i", { className: "r" }), `revisões: ${s.r}`),
              ),
            ),
          ),
        ),
      ),
      h(
        "div",
        { className: "me-leg" },
        h("span", null, h("i", { className: "e" }), "páginas marcadas como estudadas"),
        h("span", null, h("i", { className: "r" }), "revisões"),
      ),
    );
  }
  // Andamento na tela Mapas: contam as páginas de todos os mapas, agrupadas pela disciplina do mapa.
  function __MEMapas({ list }) {
    let h = __rdR.createElement,
      g = new Map();
    for (let m of list) {
      let k = m.disc || "Sem disciplina";
      (g.get(k) || g.set(k, []).get(k)).push(__meContaMapa(m));
    }
    let linhas = [...g].map(([k, cs]) => ({ id: k, nome: k, c: __meSoma(cs) })).filter((l) => l.c.t),
      c = __meSoma(linhas.map((l) => l.c));
    return h(__MEGrafico, { titulo: "ANDAMENTO DOS MAPAS", c, linhas }, h(__MESemanas, { maps: list }));
  }
