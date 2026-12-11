  // Apresentação (módulo 46): na aba Apresentação de uma página de mapa, um filme curto e interativo sobre o assunto
  // roda dentro do app. Cada apresentação é uma página HTML inteira, com estilo e script próprios, e por isso fica
  // num iframe isolado (sandbox só com scripts: não lê o banco nem a página do app).
  // As prontas vêm de src/apresentacoes/*.html, que scripts/build.mjs põe no app.js com __apPronta.
  // A página do mapa guarda só qual apresentação mostra: apr { id, at }.
  var __apProntas = [];
  // chamada pelo trecho que o build gera: { id, t título, disc disciplina, min minutos, html }
  function __apPronta(a) {
    a && a.id && a.html && __apProntas.push(a);
  }
  // a apresentação ligada a uma página, ou null
  function __apDe(page) {
    let id = page?.apr?.id;
    return (id && __apProntas.find((a) => a.id === id)) || null;
  }
  function __apInfo(a) {
    return [a.disc, a.min ? `cerca de ${a.min} min` : ""].filter(Boolean).join(" · ");
  }

  // --- aba Apresentação de uma página do mapa ---
  function __APPag({ map, page }) {
    let h = __rdR.createElement,
      ap = __apDe(page),
      [cheia, setCheia] = __rdR.useState(!1),
      box = __rdR.useRef(null),
      quadro = __rdR.useRef(null),
      sair = () => {
        setCheia(!1);
        document.fullscreenElement && document.exitFullscreen?.().catch(() => {});
      },
      abrir = () => {
        setCheia(!0);
        // tela cheia de verdade onde o navegador deixa; onde não deixa (iPhone), vale a moldura que cobre a página
        box.current?.requestFullscreen?.().catch(() => {});
        quadro.current?.focus();
      };
    __rdR.useEffect(() => {
      if (!cheia) return;
      let fs = () => document.fullscreenElement || setCheia(!1),
        tecla = (e) => e.key === "Escape" && sair();
      document.addEventListener("fullscreenchange", fs);
      document.addEventListener("keydown", tecla);
      return () => {
        document.removeEventListener("fullscreenchange", fs);
        document.removeEventListener("keydown", tecla);
      };
    }, [cheia]);
    if (!ap)
      return h(
        "section",
        { className: "mx ap", "aria-label": "Apresentação" },
        h("div", { className: "mx-top" }, h("span", { className: "small-label" }, "APRESENTAÇÃO")),
        h(
          "p",
          { className: "mx-intro" },
          page.apr?.id
            ? "A apresentação desta página não está nesta versão do app. Escolha outra."
            : "Um filme curto e interativo sobre o assunto, para ver aqui mesmo. Escolha a apresentação desta página.",
        ),
        __apProntas.length
          ? h(
              "ul",
              { className: "ap-lista" },
              __apProntas.map((a) =>
                h(
                  "li",
                  { key: a.id },
                  h("div", null, h("b", null, a.t), __apInfo(a) ? h("span", { className: "meta" }, __apInfo(a)) : null),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "qd-btn pri",
                      onClick: () => __mpUpdPage(map.id, page.id, (p) => ({ ...p, apr: { id: a.id, at: __qdNow() } })),
                    },
                    "Usar nesta página",
                  ),
                ),
              ),
            )
          : h("p", { className: "meta" }, "Ainda não há apresentações prontas."),
      );
    return h(
      "section",
      { className: "mx ap", "aria-label": "Apresentação" },
      h(
        "div",
        { className: "mx-top" },
        h("span", { className: "small-label" }, "APRESENTAÇÃO"),
        h("div", { className: "mm-btns" }, h("button", { type: "button", className: "qd-btn pri", onClick: abrir }, "Tela cheia")),
      ),
      h("h3", { className: "pc-tit" }, ap.t),
      h(
        "p",
        { className: "mx-intro" },
        __apInfo(ap) ? __apInfo(ap) + " · " : "",
        "Toque no filme para avançar. No computador, espaço avança e a seta para a esquerda volta.",
      ),
      h(
        "div",
        { ref: box, className: "ap-box" + (cheia ? " cheia" : "") },
        h("iframe", {
          ref: quadro,
          key: ap.id,
          className: "ap-quadro",
          title: ap.t,
          sandbox: "allow-scripts",
          srcDoc: ap.html,
        }),
        cheia ? h("button", { type: "button", className: "ap-fechar", onClick: sair }, "Fechar") : null,
      ),
      h(
        "div",
        { className: "mx-acoes" },
        h(
          "button",
          { type: "button", className: "text-link", onClick: () => __mpUpdPage(map.id, page.id, ({ apr, ...p }) => p) },
          __apProntas.length > 1 ? "Trocar a apresentação" : "Tirar desta página",
        ),
      ),
    );
  }
