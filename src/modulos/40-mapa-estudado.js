  // Mapa estudado e revisado: o aluno marca, na tela do mapa, quando estudou o mapa e cada dia em que o revisou.
  // Guarda no próprio documento do mapa (coleção `mapas`, módulo 29):
  //   est: "AAAA-MM-DD"  dia em que marcou como estudado ("" ou ausente: não estudado)
  //   rev: ["AAAA-MM-DD", ...]  dias em que marcou revisão (um por dia, em ordem)
  // Mostra o andamento em gráfico na tela Mapas (__MEGrafico + __MESemanas) e no Edital (módulo 34), onde a base
  // são os assuntos: cada assunto conta pelo mapa ligado a ele (__ciMapaDe).
  // Estados: "r" revisado, "e" estudado sem revisão, "n" mapa ainda não estudado, "s" assunto sem mapa (só no Edital).
  function __meRev(m) {
    return Array.isArray(m?.rev)
      ? m.rev.filter((x) => typeof x == "string" && /^\d{4}-\d\d-\d\d$/.test(x))
      : [];
  }
  function __meEst(m) {
    return typeof m?.est == "string" && /^\d{4}-\d\d-\d\d$/.test(m.est)
      ? m.est
      : "";
  }
  function __meEstado(m) {
    return !m ? "s" : __meRev(m).length ? "r" : __meEst(m) ? "e" : "n";
  }
  // No Edital um assunto com mapa vazio (criado pelo Ciclo e sem páginas) conta como "sem mapa", a não ser que já esteja marcado.
  function __meEstadoAssunto(m) {
    let s = __meEstado(m);
    return s === "n" && !m.pags.length ? "s" : s;
  }
  function __meConta(estados) {
    let c = { r: 0, e: 0, n: 0, s: 0, t: estados.length };
    for (let s of estados) c[s]++;
    return c;
  }
  function __meMarcarEst(map) {
    let rev = __meRev(map);
    if (__meEst(map)) {
      if (
        rev.length &&
        !confirm(
          `Tirar a marca de estudado também apaga ${rev.length === 1 ? "a revisão marcada" : `as ${rev.length} revisões marcadas`} neste mapa. Continuar?`,
        )
      )
        return;
      __mpUpd(map.id, (m) => ({ ...m, est: "", rev: [] }));
    } else __mpUpd(map.id, (m) => ({ ...m, est: ot(new Date()) }));
  }
  // Revisão vale para o dia de hoje: marcar de novo no mesmo dia desfaz. Revisar marca o mapa como estudado, se ainda não estava.
  function __meMarcarRev(map) {
    let hoje = ot(new Date());
    __mpUpd(map.id, (m) => {
      let rev = __meRev(m),
        tem = rev.includes(hoje);
      rev = tem
        ? rev.filter((d) => d !== hoje)
        : [...rev, hoje].sort().slice(-400);
      return { ...m, est: __meEst(m) || hoje, rev };
    });
  }
  function __MEMarcar({ map }) {
    let h = __rdR.createElement,
      hoje = ot(new Date()),
      est = __meEst(map),
      rev = __meRev(map),
      revHoje = rev.includes(hoje),
      ult = rev.filter((d) => d !== hoje).slice(-1)[0] || "";
    return h(
      "div",
      {
        className: "me-marcar",
        role: "group",
        "aria-label": "Andamento deste mapa",
      },
      h(
        "button",
        {
          type: "button",
          className: "me-tg" + (est ? " on" : ""),
          "aria-pressed": !!est,
          onClick: () => __meMarcarEst(map),
        },
        h("i", { "aria-hidden": !0 }),
        est
          ? est === hoje
            ? "Estudado hoje"
            : `Estudado em ${__mpBR(est)}`
          : "Marcar como estudado",
      ),
      h(
        "button",
        {
          type: "button",
          className: "me-tg r" + (revHoje ? " on" : ""),
          "aria-pressed": revHoje,
          onClick: () => __meMarcarRev(map),
        },
        h("i", { "aria-hidden": !0 }),
        revHoje ? "Revisado hoje" : "Marcar revisão de hoje",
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
  // Texto curto do andamento de um mapa, para cartões e quadros do edital.
  function __meRotulo(m) {
    let n = __meRev(m).length;
    return n
      ? n === 1
        ? "revisado 1×"
        : `revisado ${n}×`
      : __meEst(m)
        ? "estudado"
        : "";
  }

  let __meNomes = {
    r: "revisado",
    e: "estudado, sem revisão",
    n: "não estudado",
    s: "sem mapa",
  };
  function __mePct(v, t) {
    return t ? Math.round((v * 100) / t) : 0;
  }
  // Barra alta: um todo dividido em partes, na ordem revisado › estudado › não estudado › sem mapa.
  function __MEBarra({ c, ordem, base }) {
    let h = __rdR.createElement,
      partes = ordem.filter((k) => c[k]),
      nome = ordem
        .map((k) => `${__meNomes[k]}: ${c[k]} (${__mePct(c[k], c.t)}%)`)
        .join(", ");
    return h(
      "div",
      {
        className: "me-barra",
        role: "img",
        "aria-label": `${c.t} ${base}. ${nome}.`,
      },
      partes.map((k) =>
        h(
          "span",
          {
            key: k,
            className: "me-p " + k,
            style: { flexGrow: c[k] },
            tabIndex: 0,
            "aria-label": `${__meNomes[k]}: ${c[k]}`,
          },
          (c[k] / c.t) * 100 >= 9 ? h("b", null, __mePct(c[k], c.t), "%") : null,
          h(
            "span",
            { className: "me-tip", role: "tooltip" },
            h("b", null, __meNomes[k]),
            ` ${c[k]} de ${c.t} (${__mePct(c[k], c.t)}%)`,
          ),
        ),
      ),
    );
  }
  // titulo: rótulo da seção; c: contagem geral; linhas: [{ id, nome, cor?, c }]; base: "mapas" ou "assuntos".
  // comSem: inclui a parte "sem mapa" (Edital); dobrar: as linhas por disciplina ficam fechadas em "Ver por disciplina".
  function __MEGrafico({ titulo, c, linhas, base, comSem, dobrar, children }) {
    let h = __rdR.createElement,
      ordem = comSem ? ["r", "e", "n", "s"] : ["r", "e", "n"],
      feitos = c.r + c.e;
    if (!c.t) return null;
    return h(
      "section",
      { className: "me-graf" },
      h("span", { className: "small-label" }, titulo),
      h(
        "div",
        { className: "me-nums" },
        h(
          "div",
          null,
          h("b", null, feitos, h("small", null, ` de ${c.t}`)),
          h(
            "span",
            null,
            comSem ? "assuntos com mapa estudado" : "mapas estudados",
          ),
        ),
        h(
          "div",
          null,
          h("b", null, c.r),
          h(
            "span",
            null,
            c.r === 1
              ? comSem
                ? "assunto com mapa revisado"
                : "mapa revisado"
              : comSem
                ? "assuntos com mapa revisado"
                : "mapas revisados",
          ),
        ),
      ),
      h(__MEBarra, { c, ordem, base }),
      h(
        "div",
        { className: "me-leg" },
        ordem.map((k) =>
          h("span", { key: k }, h("i", { className: k }), __meNomes[k]),
        ),
      ),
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
                  h(
                    "span",
                    {
                      className: "me-ln",
                      style: l.cor ? { "--ci": l.cor } : null,
                    },
                    l.cor ? h("i", null) : null,
                    l.nome,
                  ),
                  h(
                    "span",
                    {
                      className: "me-fina",
                      role: "img",
                      tabIndex: 0,
                      "aria-label":
                        `${l.nome}: ` +
                        ordem.map((k) => `${__meNomes[k]} ${l.c[k]}`).join(", "),
                    },
                    ordem
                      .filter((k) => l.c[k])
                      .map((k) =>
                        h("span", {
                          key: k,
                          className: "me-p " + k,
                          style: { flexGrow: l.c[k] },
                        }),
                      ),
                    h(
                      "span",
                      { className: "me-tip", role: "tooltip" },
                      h("b", null, l.nome),
                      ordem.map((k) =>
                        h(
                          "span",
                          { key: k },
                          h("i", { className: k }),
                          `${__meNomes[k]}: ${l.c[k]}`,
                        ),
                      ),
                    ),
                  ),
                  h(
                    "span",
                    { className: "me-lv", title: `estudados de ${l.c.t}` },
                    l.c.r + l.c.e,
                    "/",
                    l.c.t,
                  ),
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
                ordem.map((k) => h("th", { key: k }, __meNomes[k])),
                h("th", null, "Total"),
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
                  ordem.map((k) => h("td", { key: k }, l.c[k])),
                  h("td", null, l.c.t),
                ),
              ),
              linhas.length > 1
                ? h(
                    "tr",
                    { className: "tot" },
                    h("td", null, "Total"),
                    ordem.map((k) => h("td", { key: k }, c[k])),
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
  // Colunas das últimas 8 semanas: mapas marcados como estudados e revisões marcadas em cada semana.
  function __MESemanas({ maps }) {
    let h = __rdR.createElement,
      atual = __meSemana(ot(new Date())),
      sem = [];
    for (let i = 7; i >= 0; i--) {
      let x = new Date(
        +atual.slice(0, 4),
        +atual.slice(5, 7) - 1,
        +atual.slice(8, 10) - i * 7,
      );
      sem.push({ d: ot(x), e: 0, r: 0 });
    }
    let por = new Map(sem.map((s) => [s.d, s]));
    for (let m of maps) {
      let e = __meEst(m);
      e && por.has(__meSemana(e)) && por.get(__meSemana(e)).e++;
      for (let r of __meRev(m))
        por.has(__meSemana(r)) && por.get(__meSemana(r)).r++;
    }
    let max = Math.max(...sem.map((s) => s.e + s.r)),
      teto = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
    if (!max)
      return h(
        "p",
        { className: "meta me-sem-v" },
        "Nas últimas 8 semanas você ainda não marcou mapas como estudados nem revisões.",
      );
    return h(
      "div",
      { className: "me-sem" },
      h("span", { className: "me-sem-t" }, "Últimas 8 semanas"),
      h(
        "div",
        { className: "me-sem-g" },
        h(
          "span",
          { className: "me-eixo", "aria-hidden": !0 },
          h("span", null, teto),
          h("span", null, teto / 2),
          h("span", null, 0),
        ),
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
                "aria-label": `Semana de ${__mpBR(s.d)}: ${s.e} ${s.e === 1 ? "mapa estudado" : "mapas estudados"}, ${s.r} ${s.r === 1 ? "revisão" : "revisões"}`,
              },
              h(
                "div",
                { className: "me-col-a" },
                s.e + s.r
                  ? h(
                      "div",
                      {
                        className: "me-pilha",
                        style: { height: ((s.e + s.r) / teto) * 100 + "%" },
                      },
                      h("small", null, s.e + s.r),
                      s.r
                        ? h("span", {
                            className: "me-p r",
                            style: { flexGrow: s.r },
                          })
                        : null,
                      s.e
                        ? h("span", {
                            className: "me-p e",
                            style: { flexGrow: s.e },
                          })
                        : null,
                    )
                  : null,
              ),
              h(
                "span",
                { className: "me-col-x" },
                i === 7 ? "esta" : __mpBR(s.d),
              ),
              h(
                "span",
                { className: "me-tip", role: "tooltip" },
                h(
                  "b",
                  null,
                  i === 7 ? "Esta semana" : `Semana de ${__mpBR(s.d)}`,
                ),
                h("span", null, h("i", { className: "e" }), `estudados: ${s.e}`),
                h("span", null, h("i", { className: "r" }), `revisões: ${s.r}`),
              ),
            ),
          ),
        ),
      ),
      h(
        "div",
        { className: "me-leg" },
        h(
          "span",
          null,
          h("i", { className: "e" }),
          "mapas marcados como estudados",
        ),
        h("span", null, h("i", { className: "r" }), "revisões"),
      ),
    );
  }
  // Andamento na tela Mapas: base são os mapas, agrupados pela disciplina do mapa.
  function __MEMapas({ list }) {
    let h = __rdR.createElement,
      g = new Map();
    for (let m of list) {
      let k = m.disc || "Sem disciplina";
      (g.get(k) || g.set(k, []).get(k)).push(__meEstado(m));
    }
    let linhas = [...g].map(([k, es]) => ({ id: k, nome: k, c: __meConta(es) })),
      c = __meConta(list.map(__meEstado));
    return h(
      __MEGrafico,
      { titulo: "ANDAMENTO DOS MAPAS", c, linhas, base: "mapas" },
      h(__MESemanas, { maps: list }),
    );
  }
