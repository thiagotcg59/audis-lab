  // Vídeos de um assunto do edital: aulas em MP4 do próprio aluno, guardadas no Google Drive dele e não compartilhadas.
  // Cartão "Vídeos" na página do assunto (__VDCartao) e o player em tela cheia (__VD).
  // O Audis guarda só o endereço do arquivo, nunca o vídeo: quem decide quem pode ver é o Google, pela conta conectada no navegador.
  //   videos/<id>  { aid (id do assunto), nome, fid (id do arquivo no Drive), rk (chave de recurso, só em arquivos antigos), at, up }
  // O player é o do próprio Drive (/preview), num iframe. Com arquivo privado ele depende dos cookies do Google dentro de
  // outra página, que alguns navegadores bloqueiam; por isso "Abrir no Google Drive" fica sempre à vista.
  var __vdStore = { items: {}, ready: !1, loaded: !1, listeners: new Set() };
  function __vdEmit() {
    __vdStore.listeners.forEach((f) => {
      try {
        f();
      } catch {}
    });
  }
  function __vdInit() {
    if (__vdStore.ready) return;
    __vdStore.ready = !0;
    let fim = () => {
      __vdStore.loaded = !0;
      __vdEmit();
    };
    (async () => {
      try {
        let db = await ka("db");
        if (!db) return fim();
        db.collection("videos")
          .limit(1e3)
          .onSnapshot((snap) => {
            let m = {};
            for (let d of snap.docs) {
              let x = d.exists ? d.data() : null;
              x && typeof x.aid == "string" && __vdIdOk(x.fid) && (m[d.id] = { ...x, id: d.id });
            }
            __vdStore.items = m;
            fim();
          }, fim);
      } catch {
        fim();
      }
    })();
  }
  function __vdUse() {
    let [, f] = __rdR.useReducer((x) => x + 1, 0);
    __rdR.useEffect(() => {
      __vdInit();
      __vdStore.listeners.add(f);
      return () => {
        __vdStore.listeners.delete(f);
      };
    }, []);
  }
  function __vdDoAssunto(aid) {
    return Object.values(__vdStore.items)
      .filter((v) => v.aid === aid)
      .sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
  }
  function __vdIdOk(s) {
    return typeof s == "string" && /^[\w-]{20,120}$/.test(s);
  }
  // Tira o id do arquivo de um link do Drive. Devolve { fid, rk } ou { erro }.
  function __vdLer(txt) {
    let u;
    txt = String(txt || "").trim();
    try {
      u = new URL(/^https?:\/\//i.test(txt) ? txt : "https://" + txt);
    } catch {}
    if (!u || !/^(drive|docs)\.google\.com$/i.test(u.hostname)) return { erro: "Cole o link de um vídeo do Google Drive (começa com drive.google.com)." };
    if (/\/folders\//.test(u.pathname)) return { erro: "Esse link é de uma pasta. Abra a pasta e copie o link do vídeo." };
    let fid = (/\/file\/(?:u\/\d+\/)?d\/([^/]+)/.exec(u.pathname) || [])[1] || u.searchParams.get("id"),
      rk = u.searchParams.get("resourcekey") || "";
    if (!__vdIdOk(fid)) return { erro: "Não achei o vídeo nesse link. No Drive, use Compartilhar › Copiar link." };
    return { fid, rk: /^[\w-]{1,80}$/.test(rk) ? rk : "" };
  }
  function __vdUrl(v, modo) {
    return `https://drive.google.com/file/d/${v.fid}/${modo}` + (v.rk ? "?resourcekey=" + v.rk : "");
  }
  // Gravam primeiro e só depois mostram: um erro nunca deixa na tela um vídeo que não foi salvo.
  async function __vdGrava(v) {
    let db = await ka("db");
    if (!db) throw { code: "unavailable" };
    let { id, ...data } = { ...v, up: __qdNow() };
    await __qdQueue("vd:" + id, () => db.doc("videos/" + id).set(data));
    __vdStore.items = { ...__vdStore.items, [id]: { ...data, id } };
    __vdEmit();
  }
  async function __vdApaga(v) {
    let db = await ka("db");
    if (!db) throw { code: "unavailable" };
    await __qdQueue("vd:" + v.id, () => db.doc("videos/" + v.id).delete());
    let { [v.id]: _, ...resto } = __vdStore.items;
    __vdStore.items = resto;
    __vdEmit();
  }

  function __VD({ v, onClose }) {
    let h = __rdR.createElement,
      dlg = __rdR.useRef(null);
    __rdR.useEffect(() => {
      let d = dlg.current;
      d.open || d.showModal();
      return () => {
        d.open && d.close();
      };
    }, []);
    return h(
      "dialog",
      { ref: dlg, className: "vd", "aria-label": v.nome, onClose },
      h(
        "div",
        { className: "vd-topo" },
        h("b", null, v.nome),
        h("a", { className: "qd-btn", href: __vdUrl(v, "view"), target: "_blank", rel: "noopener noreferrer" }, "Abrir no Google Drive ↗"),
        h("button", { type: "button", className: "qd-btn pri", onClick: onClose }, "Fechar"),
      ),
      h("iframe", { src: __vdUrl(v, "preview"), title: v.nome, allow: "autoplay; fullscreen", allowFullScreen: !0 }),
      h("p", { className: "vd-nota" }, "Se o vídeo não aparecer ou pedir acesso, toque em Abrir no Google Drive e entre com a sua conta."),
    );
  }

  function __VDCartao({ a }) {
    __vdUse();
    let h = __rdR.createElement,
      lista = __vdDoAssunto(a.id),
      [vendo, setVendo] = __rdR.useState(""),
      [form, setForm] = __rdR.useState(null), // { id (vazio = novo), nome, link }
      [erro, setErro] = __rdR.useState(""),
      [salvando, setSalvando] = __rdR.useState(!1),
      aberto = lista.find((v) => v.id === vendo),
      abrirForm = (f) => {
        setErro("");
        setForm(f);
      },
      tentar = async (fn) => {
        setSalvando(!0);
        setErro("");
        try {
          await fn();
          setForm(null);
        } catch {
          setErro("Não foi possível salvar agora. Tente de novo.");
        }
        setSalvando(!1);
      },
      salvar = (e) => {
        e.preventDefault();
        let x = __vdLer(form.link);
        if (x.erro) return setErro(x.erro);
        let velho = __vdStore.items[form.id];
        if (lista.some((v) => v.fid === x.fid && v.id !== form.id)) return setErro("Esse vídeo já está neste assunto.");
        tentar(() =>
          __vdGrava({ at: __qdNow(), ...velho, id: form.id || __mpId("vd"), aid: a.id, fid: x.fid, rk: x.rk, nome: form.nome.trim().slice(0, 140) || "Aula " + (lista.length + (velho ? 0 : 1)) }),
        );
      },
      campo = (k, rot, mais) =>
        h("label", null, h("span", null, rot), h("input", { value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }), ...mais }));
    return h(
      "section",
      { className: "as-c vd-cartao" },
      h("span", { className: "small-label" }, "VÍDEOS DO ASSUNTO"),
      lista.length
        ? h(
            "ul",
            { className: "vd-lista" },
            lista.map((v) =>
              h(
                "li",
                { key: v.id },
                h("button", { type: "button", className: "vd-ver", onClick: () => setVendo(v.id) }, h("i", { "aria-hidden": !0 }, "▶"), h("span", null, v.nome)),
                h("button", { type: "button", className: "vd-ed", "aria-label": "Editar " + v.nome, onClick: () => abrirForm({ id: v.id, nome: v.nome, link: __vdUrl(v, "view") }) }, "Editar"),
              ),
            ),
          )
        : h("p", null, "Coloque aqui as suas aulas em vídeo. O arquivo fica no seu Google Drive e só o link é guardado."),
      form
        ? h(
            "form",
            { className: "vd-form", onSubmit: salvar },
            campo("link", "Link do vídeo no Google Drive", { required: !0, inputMode: "url", autoComplete: "off", autoFocus: !form.id, placeholder: "https://drive.google.com/file/d/…" }),
            campo("nome", "Nome da aula", { maxLength: 140, placeholder: "Aula " + (lista.length + 1) }),
            h("p", { className: "pf-meta" }, "Para só você ver, deixe o Acesso geral do arquivo como Restrito no Drive, sem outras pessoas na lista."),
            h(
              "div",
              { className: "mm-btns" },
              h("button", { type: "submit", className: "qd-btn pri", disabled: salvando }, "Salvar"),
              h("button", { type: "button", className: "qd-btn", onClick: () => abrirForm(null) }, "Cancelar"),
              form.id
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "qd-btn",
                      disabled: salvando,
                      onClick: () => confirm("Tirar este vídeo do assunto? O arquivo continua no seu Google Drive.") && tentar(() => __vdApaga(__vdStore.items[form.id])),
                    },
                    "Tirar do assunto",
                  )
                : null,
            ),
          )
        : h(
            "div",
            { className: "mm-btns" },
            h("button", { type: "button", className: "qd-btn" + (lista.length ? "" : " pri"), disabled: !__vdStore.loaded, onClick: () => abrirForm({ id: "", nome: "", link: "" }) }, "Adicionar vídeo"),
          ),
      erro ? h("p", { className: "tc-erro", role: "alert" }, erro) : null,
      aberto ? h(__VD, { key: aberto.id, v: aberto, onClose: () => setVendo("") }) : null,
    );
  }
