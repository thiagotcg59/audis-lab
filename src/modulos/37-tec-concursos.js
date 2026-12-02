  // Caderno do TEC Concursos de cada assunto do edital. O aluno cria o caderno no site do TEC e cola o link aqui;
  // a página do assunto (módulo 36) mostra "Abrir no TEC" e o quadro do Edital (módulo 34) ganha a etiqueta "TEC".
  // Guarda em ciclo/tec (veja o módulo 33): { l: { <id do assunto>: "<link>" } }. Não usa IA.
  // Aceita o link sozinho ou o texto de compartilhar do TEC, de onde tira o primeiro endereço.
  function __tcLinks() {
    let l = __ciStore.tec && __ciStore.tec.l;
    return l && typeof l == "object" ? l : {};
  }
  function __tcDe(assId) {
    let u = __tcLinks()[assId];
    return typeof u == "string" && /^https?:\/\//i.test(u) ? u : "";
  }
  // devolve o link limpo, ou "" se o texto não tem um endereço da internet
  function __tcLimpa(texto) {
    let m = String(texto || "").match(/https?:\/\/[^\s<>"']+/i) || String(texto || "").match(/(?:www\.)?tecconcursos\.com\.br\/[^\s<>"']*/i);
    if (!m) return "";
    let u = m[0].replace(/[).,;!?]+$/, "");
    /^https?:/i.test(u) || (u = "https://" + u);
    try {
      let x = new URL(u);
      return /^https?:$/.test(x.protocol) && x.hostname.includes(".") ? x.href : "";
    } catch {
      return "";
    }
  }
  const __tcEhTec = (u) => /(^|\.)tecconcursos\.com\.br$/i.test((() => { try { return new URL(u).hostname; } catch { return ""; } })());
  // No Android, o link do TEC vai como "intent": o Android abre o app do TEC se ele estiver instalado e souber abrir
  // esse endereço; se não, segue para o navegador (browser_fallback_url), como um link comum.
  // __tcPacote: nome do app do TEC na Play Store (o "id=" do link da loja). Com ele, o Android vai direto para o app;
  // vazio, o Android escolhe quem abre o endereço (o app do TEC, se ele se declarar para esses links).
  var __tcPacote = "com.tecconcursos";
  function __tcLink(u) {
    if (!__tcAndroid() || !__tcEhTec(u)) return { href: u, target: "_blank", rel: "noopener noreferrer" };
    let x = new URL(u);
    return {
      href:
        "intent://" + x.host + x.pathname + x.search + "#Intent;scheme=" + x.protocol.slice(0, -1) +
        ";action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;" +
        (__tcPacote ? "package=" + __tcPacote + ";" : "") +
        "S.browser_fallback_url=" + encodeURIComponent(u) + ";end",
    };
  }
  // Só abre o app do TEC na tela inicial dele (sem ir a um caderno). É o caminho garantido no Android quando o app
  // não aceita abrir o link do caderno; sem o app instalado, vai para o link no navegador.
  function __tcApp(u) {
    return {
      href:
        "intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=" + __tcPacote +
        ";S.browser_fallback_url=" + encodeURIComponent(u || "https://www.tecconcursos.com.br/") + ";end",
    };
  }
  const __tcAndroid = () => typeof navigator != "undefined" && /Android/i.test(navigator.userAgent || "");
  function __tcSalvar(assId, url) {
    let l = { ...__tcLinks() };
    url ? (l[assId] = url) : delete l[assId];
    return __ciSave("tec", { l });
  }
  // Cartão "TEC CONCURSOS" da página do assunto
  function __TCCartao({ a }) {
    __ciUse();
    let h = __rdR.createElement,
      atual = __tcDe(a.id),
      [edita, setEdita] = __rdR.useState(!1),
      [txt, setTxt] = __rdR.useState(""),
      [erro, setErro] = __rdR.useState(""),
      abrirEdicao = () => (setTxt(atual), setErro(""), setEdita(!0)),
      salvar = (e) => {
        e && e.preventDefault();
        let u = __tcLimpa(txt);
        if (!txt.trim()) return setErro("Cole o link do caderno.");
        if (!u) return setErro("Não achei um link nesse texto. Copie o endereço do caderno no TEC e cole aqui.");
        __tcSalvar(a.id, u);
        setEdita(!1);
        setErro("");
      };
    if (edita || !atual)
      return h(
        "section",
        { className: "as-c tc" },
        h("span", { className: "small-label" }, "TEC CONCURSOS"),
        h("p", null, atual ? "Troque o link do caderno deste assunto." : "Crie o caderno de questões deste assunto no TEC e cole o link aqui."),
        h(
          "form",
          { className: "tc-form", onSubmit: salvar },
          h("input", {
            type: "text", // não "url": o navegador recusaria o texto de compartilhar do TEC, de onde o link é tirado
            inputMode: "url",
            autoComplete: "off",
            placeholder: "https://www.tecconcursos.com.br/…",
            value: txt,
            "aria-label": "Link do caderno no TEC Concursos",
            onChange: (e) => (setTxt(e.target.value), setErro("")),
          }),
          erro ? h("p", { className: "tc-erro", role: "alert" }, erro) : null,
          h(
            "div",
            { className: "mm-btns" },
            h("button", { type: "submit", className: "qd-btn pri" }, "Salvar link"),
            atual ? h("button", { type: "button", className: "qd-btn", onClick: () => setEdita(!1) }, "Cancelar") : null,
            h("a", { className: "qd-btn", ...(__tcAndroid() ? __tcApp() : __tcLink("https://www.tecconcursos.com.br/")) }, "Abrir o TEC ↗"),
          ),
        ),
      );
    let tec = __tcEhTec(atual);
    return h(
      "section",
      { className: "as-c tc" },
      h("span", { className: "small-label" }, "TEC CONCURSOS"),
      h("p", { className: "tc-url", title: atual }, atual.replace(/^https?:\/\/(www\.)?/i, "")),
      __tcAndroid() && tec ? h("p", { className: "tc-dica" }, "Se o caderno abrir no navegador, use “Só abrir o app” e procure o caderno nos seus cadernos do TEC.") : null,
      h(
        "div",
        { className: "mm-btns" },
        h("a", { className: "qd-btn pri", ...__tcLink(atual) }, tec ? "Abrir no TEC ↗" : "Abrir o link ↗"),
        __tcAndroid() && tec ? h("a", { className: "qd-btn", ...__tcApp(atual) }, "Só abrir o app") : null,
        h("button", { type: "button", className: "qd-btn", onClick: abrirEdicao }, "Trocar"),
        h(
          "button",
          { type: "button", className: "qd-btn", onClick: () => confirm("Tirar o link do caderno deste assunto? O caderno continua no TEC.") && __tcSalvar(a.id, "") },
          "Tirar",
        ),
      ),
    );
  }
  // Etiqueta "TEC" no quadro do assunto, na tela Edital. Fica fora do link do quadro (um link não pode ter outro dentro).
  function __TCEtiqueta({ a }) {
    let u = __tcDe(a.id);
    return u
      ? __rdR.createElement(
          "a",
          { className: "ed-tec", ...__tcLink(u), title: "Abrir o caderno no TEC Concursos", "aria-label": "Abrir no TEC: " + __edNome(a.t) },
          "TEC ↗",
        )
      : null;
  }
