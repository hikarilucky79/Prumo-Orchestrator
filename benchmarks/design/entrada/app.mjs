import {
  DIAS,
  LUZES,
  PLANTAS,
  VAZIO,
  agenda,
  comDiaFixo,
  completo,
  diaImporta,
  limpar,
} from "./plano.mjs";

const app = document.getElementById("app");
const CHAVE = "rega:entrada";
const RETOMAVEIS = ["plantas", "luz", "dia", "plano", "conta", "inicio"];

// ---- State kept on the device. The password is never part of it. ----

function ler() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE)) ?? {};
    return {
      respostas: limpar(salvo.respostas),
      tela: RETOMAVEIS.includes(salvo.tela) ? salvo.tela : null,
    };
  } catch {
    return { respostas: limpar(VAZIO), tela: null };
  }
}
function guardar() {
  try {
    if (!respostas.plantas.length) localStorage.removeItem(CHAVE);
    else localStorage.setItem(CHAVE, JSON.stringify({ respostas, tela }));
  } catch {
    // Storage blocked or full: the flow still works until the app closes.
  }
}

const chave = new URLSearchParams(location.search).get("redefinir");
let { respostas, tela } = ler();
let conta = null;
let email = "";
let retomou = false;
let abertura = "carregando";
let semServidor = false;

// ---- Helpers ----

const esc = (texto) =>
  String(texto).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const juntar = (textos) =>
  textos.length < 2
    ? textos.join("")
    : textos.slice(0, -1).join(", ") + " e " + textos.at(-1);
/** "Samambaia e jiboia": only the first name starts with a capital. */
const nomes = (plantas) =>
  juntar(plantas.map((p, i) => (i ? p.nome.toLowerCase() : p.nome)));
const comArtigo = (plantas) =>
  juntar(plantas.map((p) => `${p.artigo} ${p.nome.toLowerCase()}`));

const iguais = (a, b) => JSON.stringify(a) === JSON.stringify(b);

class Falha extends Error {
  constructor(tipo) {
    super(tipo);
    this.tipo = tipo;
  }
}
async function api(metodo, rota, corpo) {
  let resposta;
  try {
    resposta = await fetch("/api/" + rota, {
      method: metodo,
      headers: { "content-type": "application/json" },
      body: corpo && JSON.stringify(corpo),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Falha(navigator.onLine ? "servidor" : "internet");
  }
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Falha(dados.erro ?? "servidor");
  return dados;
}

// ---- Navigation ----

const perguntas = (r = respostas) =>
  diaImporta(r) ? ["plantas", "luz", "dia"] : ["plantas", "luz"];

/** Sends the person to the first missing answer instead of a broken screen. */
function permitida(destino) {
  if (!Object.hasOwn(TELAS, destino) || (destino === "redefinir" && !chave))
    return permitida("entrada");
  // After signing in, going back must not reopen the questions just sent.
  const guardado = conta?.respostas && !completo(respostas);
  if (guardado && RETOMAVEIS.includes(destino)) return "inicio";
  const exige = { luz: 1, dia: 2, plano: 2, conta: 2 }[destino] ?? 0;
  if (exige >= 1 && !respostas.plantas.length) return "plantas";
  if (exige >= 2 && !respostas.luz) return "luz";
  if (destino === "dia" && !diaImporta(respostas)) return "plano";
  if (destino === "inicio" && !conta && !completo(respostas)) return "entrada";
  if (destino === "enviado" && !email) return "esqueci";
  if (["entrada", "conta", "entrar"].includes(destino) && conta)
    return "inicio";
  return destino;
}
function mostrar(destino) {
  tela = permitida(destino);
  if (RETOMAVEIS.includes(tela)) guardar();
  // A copy equal to the plan of the account must not outlive the session.
  if (tela === "inicio" && iguais(conta?.respostas, respostas))
    esquecerRespostas();
  desenhar();
}
function ir(destino, { volta, trocar } = {}) {
  retomou = false;
  const estado = { tela: destino, volta, de: tela };
  history[trocar ? "replaceState" : "pushState"](estado, "", "#" + destino);
  mostrar(destino);
  return false;
}
/** Uses the browser history when it leads to the same place. */
function voltar(destino) {
  if (history.state?.de === destino) history.back();
  else ir(destino, { trocar: true });
}
addEventListener("popstate", () => {
  retomou = false;
  mostrar(location.hash.slice(1) || "entrada");
});

// ---- Pieces ----

const topo = (meio = "") =>
  `<div class="topo"><button class="voltar" data-acao="voltar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5 7.5 12l7 7"/></svg>Voltar</button>${meio}</div>`;

function progresso() {
  const lista = perguntas();
  const n = lista.indexOf(tela) + 1;
  return `<div class="barra" aria-hidden="true">${lista
    .map((_, i) => `<i${i < n ? ' class="feito"' : ""}></i>`)
    .join("")}</div><p class="conta-passos">${n} de ${lista.length}</p>`;
}

function valor(campo, r = respostas) {
  if (campo === "plantas")
    return nomes(PLANTAS.filter((p) => r.plantas.includes(p.id)));
  if (campo === "luz") return LUZES.find((l) => l.id === r.luz)?.nome ?? "";
  return DIAS.find((d) => d.id === r.dia)?.nome ?? "Qualquer dia";
}
const ROTULOS = { plantas: "Plantas", luz: "Luz", dia: "Melhor dia" };

/** Answers already given, each with its own way back. */
function ficha(campos, r) {
  if (!campos.length) return "";
  return `<dl class="ficha">${campos
    .map(
      (c) =>
        `<div><dt>${ROTULOS[c]}</dt><dd>${esc(valor(c, r))}</dd><dd class="mudar"><button class="link" data-mudar="${c}">Mudar<span class="so-leitor"> ${ROTULOS[c].toLowerCase()}</span></button></dd></div>`,
    )
    .join("")}</dl>`;
}

const aviso = (texto, botao = "", tipo = "") =>
  `<div class="aviso ${tipo}"><p>${texto}</p>${botao}</div>`;

const avisoRetomada = () =>
  retomou
    ? aviso(
        "Você voltou para onde parou.",
        `<button class="link" data-acao="recomecar">Recomeçar</button>`,
      )
    : "";

const opcao = (tipo, nome, o, marcada) =>
  `<label class="opcao"><input type="${tipo}" name="${nome}" value="${o.id}"${marcada ? " checked" : ""}><span>${o.nome}${o.ajuda ? `<small>${o.ajuda}</small>` : ""}</span></label>`;

const campo = (id, rotulo, atributos, ajuda = "") =>
  `<div class="campo"><label for="${id}">${rotulo}</label><div class="caixa"><input id="${id}" name="${id}" aria-describedby="${id}-erro${ajuda ? ` ${id}-ajuda` : ""}" ${atributos}>${id === "senha" ? '<button type="button" class="link" data-acao="ver">Mostrar<span class="so-leitor"> senha</span></button>' : ""}</div>${ajuda ? `<p class="ajuda" id="${id}-ajuda">${ajuda}</p>` : ""}<p class="erro" id="${id}-erro"></p></div>`;
const campoEmail = () =>
  campo(
    "email",
    "E-mail",
    `type="email" autocomplete="email" autocapitalize="none" spellcheck="false" value="${esc(email)}"`,
  );
const campoSenha = (nova, rotulo = nova ? "Crie uma senha" : "Senha") =>
  campo(
    "senha",
    rotulo,
    `type="password" autocomplete="${nova ? "new-password" : "current-password"}"`,
    nova ? "Use 8 caracteres ou mais." : "",
  );

const pergunta = ({
  titulo,
  ajuda,
  opcoes,
  grade = "",
  botao = "Continuar",
}) => {
  const anteriores = perguntas().slice(0, perguntas().indexOf(tela));
  return `${topo(progresso())}${avisoRetomada()}${ficha(anteriores)}
    <form class="tela" novalidate><fieldset aria-describedby="ajuda erro-pergunta"><legend><h1 tabindex="-1">${titulo}</h1></legend>
    <p class="ajuda" id="ajuda">${ajuda}</p><p class="erro" id="erro-pergunta"></p><div class="opcoes ${grade}">${opcoes}</div></fieldset>
    <div class="rodape"><button class="principal">${botao}</button></div></form>`;
};

// ---- Dates ----

const dataCurta = (d) =>
  `${DIAS.find((x) => x.id === d.getDay()).nome}, ${d.getDate()}/${d.getMonth() + 1}`;
const quando = ({ n, data }) =>
  n === 0 ? "Hoje" : n === 1 ? "Amanhã" : dataCurta(data);

function resumo(r) {
  const { regas } = agenda(r);
  const [primeira] = regas;
  const quais = comArtigo(primeira.plantas);
  return {
    titulo:
      primeira.n === 0
        ? `Hoje, confira ${quais}`
        : `${quando(primeira)}, confira ${quais}`,
    proximas: regas.slice(1, 5),
  };
}
// Nobody was asked about the last watering, so the plan never orders one.
const ressalva = `<p class="apoio">Regue se a terra estiver seca ao toque. Se ainda estiver úmida, confira de novo amanhã.</p>`;
const lista = (regas) =>
  `<h2>Próximas regas</h2><ul class="regas">${regas
    .map(
      (r) =>
        `<li><strong>${quando(r)}</strong><span>${nomes(r.plantas)}</span></li>`,
    )
    .join("")}</ul>`;
function intervalos(r) {
  return `<h2>Intervalo de cada planta</h2><ul class="regas">${agenda(r)
    .plantas.map(
      (p) =>
        `<li class="intervalo"><span>${p.nome}</span><span>${p.passo === 1 ? "todo dia" : `a cada ${p.passo} dias`}</span></li>`,
    )
    .join("")}</ul>`;
}

// ---- Screens ----

const TELAS = {
  entrada: () => `<div class="tela entrada">
      <p class="marca">Rega</p><img class="arte" src="plantas.svg" alt="" width="390" height="300">
      <h1 tabindex="-1">Saiba o dia certo de regar cada planta</h1>
      <p class="apoio">Responda até três perguntas e veja o seu plano. A conta fica para depois.</p>
      <div class="rodape">${semServidor ? aviso("Não deu para falar com o servidor. Você pode começar e criar a conta depois.") : ""}<button class="principal" data-ir="plantas">Montar meu plano</button>
      <button class="secundario" data-ir="entrar">Já tenho conta</button></div></div>`,

  plantas: () =>
    pergunta({
      titulo: "Quais plantas você tem?",
      ajuda: "Cada uma tem o seu intervalo de rega. Marque todas.",
      opcoes: PLANTAS.map((p) =>
        opcao("checkbox", "plantas", p, respostas.plantas.includes(p.id)),
      ).join(""),
    }),

  luz: () =>
    pergunta({
      titulo: "Quanta luz elas recebem?",
      ajuda:
        "Com mais luz, a terra seca antes. Se variar, escolha a do lugar com menos luz.",
      opcoes: LUZES.map((l) =>
        opcao("radio", "luz", l, respostas.luz === l.id),
      ).join(""),
    }),

  dia: () =>
    pergunta({
      titulo: "Que dia é melhor para você?",
      ajuda: `Opcional. Só muda o dia d${juntar(
        comDiaFixo(respostas).map((p) => `${p.artigo} ${p.nome.toLowerCase()}`),
      )
        .replaceAll(" e ", " e d")
        .replaceAll(", ", ", d")}.`,
      grade: "dias",
      opcoes:
        DIAS.map((d) => opcao("radio", "dia", d, respostas.dia === d.id)).join(
          "",
        ) + opcao("radio", "dia", { id: "", nome: "Tanto faz" }),
      botao: respostas.dia === null ? "Pular" : "Continuar",
    }),

  plano: () => {
    const { titulo, proximas } = resumo(respostas);
    return `${topo()}${avisoRetomada()}<div class="tela"><h1 tabindex="-1">${titulo}</h1>${ressalva}
      ${lista(proximas)}${intervalos(respostas)}<h2>Suas respostas</h2>${ficha(perguntas())}
      <div class="rodape"><button class="principal" data-ir="conta">Criar conta e guardar</button>
      <button class="secundario" data-ir="inicio">Continuar sem conta</button></div></div>`;
  },

  conta: () => `${topo()}${avisoRetomada()}<form class="tela" novalidate>
      <h1 tabindex="-1">Crie a conta para guardar o plano</h1>
      <p class="apoio">Assim você abre o mesmo plano em outro aparelho.</p>
      ${campoEmail()}${campoSenha(true)}
      <div class="campo"><div class="aceite"><input type="checkbox" id="aceite" name="aceite" aria-describedby="aceite-erro">
      <label for="aceite">Li e aceito a política de privacidade</label></div>
      <button type="button" class="link" data-acao="politica">Ler a política</button><p class="erro" id="aceite-erro"></p></div>
      <div class="rodape"><div id="falha" role="alert"></div><button class="principal">Criar conta</button>
      <button type="button" class="secundario" data-ir="entrar">Já tenho conta</button></div></form>`,

  entrar: () => `${topo()}<form class="tela" novalidate>
      <h1 tabindex="-1">Entre na sua conta</h1>
      ${campoEmail()}${campoSenha(false)}
      <button type="button" class="link" data-ir="esqueci">Esqueci a senha</button>
      <div class="rodape"><div id="falha" role="alert"></div><button class="principal">Entrar</button>
      <button type="button" class="secundario" data-acao="criar">Criar conta</button></div></form>`,

  esqueci: () => `${topo()}<form class="tela" novalidate>
      <h1 tabindex="-1">Receba um link para criar outra senha</h1>
      <p class="apoio">Escreva o e-mail da sua conta.</p>${campoEmail()}
      <div class="rodape"><div id="falha" role="alert"></div><button class="principal">Enviar link</button></div></form>`,

  enviado:
    () => `${topo()}<div class="tela"><h1 tabindex="-1">Confira o seu e-mail</h1>
      <p class="apoio">Se ${email ? `<strong>${esc(email)}</strong>` : "esse e-mail"} tiver conta, o link chega em alguns minutos e vale por 30 minutos. Veja também o spam.</p>
      <div class="rodape"><div id="falha" role="alert"></div><button class="secundario" data-acao="reenviar">Enviar de novo</button>
      <button class="secundario" data-ir="esqueci">Usar outro e-mail</button></div></div>`,

  redefinir: () => `<form class="tela" novalidate><p class="marca">Rega</p>
      <h1 tabindex="-1">Crie uma senha nova</h1>${campoSenha(true, "Senha nova")}
      <div class="rodape"><div id="falha" role="alert"></div><button class="principal">Salvar e entrar</button></div></form>`,

  vencido:
    () => `<div class="tela"><p class="marca">Rega</p><h1 tabindex="-1">Este link não vale mais</h1>
      <p class="apoio">Ele já foi usado ou passou dos 30 minutos. Peça outro para criar a senha.</p>
      <div class="rodape"><button class="principal" data-ir="esqueci">Pedir outro link</button></div></div>`,

  inicio: () => {
    const r = conta?.respostas ?? respostas;
    const sair = conta
      ? `<div class="sessao"><p>${esc(conta.email)}</p><button class="link" data-acao="sair">Sair</button></div>`
      : "";
    if (!completo(r))
      return `<div class="tela"><p class="marca">Rega</p><h1 tabindex="-1">Você ainda não tem um plano</h1>
        <p class="apoio">Conte quais são as suas plantas e veja os dias de rega.</p>
        <div class="rodape"><button class="principal" data-ir="plantas">Montar meu plano</button></div>${sair}</div>`;
    const botoes = (...lista) =>
      `<div class="escolha">${lista.map(([acao, texto]) => `<button class="link" data-acao="${acao}">${texto}</button>`).join("")}</div><div id="falha" role="alert"></div>`;
    let nota = "";
    if (!conta)
      nota = aviso(
        "Seu plano está só neste aparelho.",
        `<button class="link" data-ir="conta">Criar conta</button>`,
      );
    else if (!conta.respostas)
      nota = aviso(
        "Este plano ainda não está na sua conta.",
        botoes(["usar-novas", "Guardar na conta"]),
      );
    else if (completo(respostas) && !iguais(respostas, r))
      nota = aviso(
        `Este plano está na sua conta. Neste aparelho há outro: <strong>${valor("plantas").toLowerCase()}</strong>. Trocar substitui o plano da conta.`,
        botoes(
          ["usar-novas", "Trocar pelo deste aparelho"],
          ["manter", "Manter o da conta"],
        ),
      );
    const { titulo, proximas } = resumo(r);
    return `<div class="tela"><p class="marca">Rega</p><h1 tabindex="-1">${titulo}</h1>${ressalva}
      ${nota}
      ${lista(proximas)}${intervalos(r)}${nota && conta ? "" : `<h2>Suas respostas</h2>${ficha(perguntas(r), r)}`}${sair}</div>`;
  },
};
const ANTERIOR = {
  plantas: () => (conta ? "inicio" : "entrada"),
  luz: () => "plantas",
  dia: () => "luz",
  plano: () => perguntas().at(-1),
  conta: () => "plano",
  entrar: () => (completo(respostas) ? "conta" : "entrada"),
  esqueci: () => "entrar",
  enviado: () => "esqueci",
};

function desenhar({ foco = true } = {}) {
  app.dataset.tela = tela;
  app.removeAttribute("data-ocupado");
  if (abertura === "carregando") {
    app.innerHTML = `<div class="tela espera"><p class="marca">Rega</p><p role="status">Abrindo…</p></div>`;
    return;
  }
  app.innerHTML = TELAS[tela]();
  const titulo = app.querySelector("h1");
  document.title = `${titulo.textContent} | Rega`;
  scrollTo(0, 0);
  if (foco) titulo.focus({ preventScroll: true });
}

// ---- Errors ----

function erro(id, texto) {
  const alvo = document.getElementById(id + "-erro");
  const entrada = document.getElementById(id);
  alvo.innerHTML = texto;
  if (texto) alvo.setAttribute("role", "alert");
  else alvo.removeAttribute("role");
  entrada.toggleAttribute("aria-invalid", Boolean(texto));
  if (texto) entrada.setAttribute("aria-invalid", "true");
}
/** Checks the fields, shows every problem and focuses the first one. */
function validar(form) {
  const problemas = [];
  const conferir = (id, ok, texto) => {
    if (!form.elements[id]) return;
    erro(id, ok ? "" : texto);
    if (!ok) problemas.push(form.elements[id]);
  };
  if (form.elements.email) email = form.elements.email.value.trim();
  const senha = form.elements.senha?.value ?? "";
  const nova = form.elements.senha?.autocomplete === "new-password";
  conferir(
    "email",
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    email
      ? "Confira o e-mail. Ele deve ser como nome@exemplo.com."
      : "Escreva o seu e-mail.",
  );
  conferir(
    "senha",
    nova ? senha.length >= 8 : senha,
    nova ? "A senha precisa de 8 caracteres ou mais." : "Escreva a sua senha.",
  );
  conferir(
    "aceite",
    form.elements.aceite?.checked,
    "Para criar a conta, aceite a política de privacidade.",
  );
  problemas[0]?.focus();
  return !problemas.length;
}
const AVISOS = {
  internet: () =>
    completo(respostas)
      ? "Sem internet. Suas respostas estão guardadas neste aparelho."
      : "Sem internet. Confira a conexão e tente de novo.",
  servidor: () => "Não deu para falar com o servidor. Tente de novo.",
};
function falhar(tipo, botao) {
  const alvo = document.getElementById("falha");
  if (!alvo) return;
  const texto = (AVISOS[tipo] ?? AVISOS.servidor)();
  alvo.dataset.tipo = tipo;
  alvo.innerHTML = aviso(texto, "", "grave");
  if (botao) botao.textContent = "Tentar de novo";
}
addEventListener("online", () => {
  const alvo = document.getElementById("falha");
  if (alvo?.dataset.tipo !== "internet") return;
  delete alvo.dataset.tipo;
  alvo.innerHTML = aviso("A internet voltou. Pode tentar de novo.");
});

// ---- Actions that talk to the server ----

async function enviar(botao, textoEspera, acao) {
  if (botao.getAttribute("aria-disabled") === "true") return;
  const original = botao.dataset.texto ?? botao.textContent;
  botao.dataset.texto = original;
  const alvo = document.getElementById("falha");
  if (alvo) alvo.innerHTML = "";
  // aria-disabled keeps the focus, which `disabled` would drop.
  botao.setAttribute("aria-disabled", "true");
  botao.textContent = textoEspera;
  app.toggleAttribute("data-ocupado", true);
  try {
    await acao();
  } catch (e) {
    if (!(e instanceof Falha)) throw e;
    // The person left this screen while waiting: there is nowhere to show it.
    if (!botao.isConnected) return;
    botao.textContent = original;
    if (["internet", "servidor"].includes(e.tipo)) falhar(e.tipo, botao);
    else recusa(e.tipo);
  } finally {
    botao.removeAttribute("aria-disabled");
    if (botao.isConnected) app.removeAttribute("data-ocupado");
  }
}
function recusa(tipo) {
  const entrada = (id) => document.getElementById(id);
  if (tipo === "email_usado") {
    erro(
      "email",
      `Este e-mail já tem conta. <button type="button" class="link" data-ir="entrar">Entrar com este e-mail</button>`,
    );
    entrada("email").focus();
  } else if (tipo === "senha") {
    entrada("senha").value = "";
    erro("senha", "E-mail ou senha não conferem. Tente outra vez.");
    entrada("senha").focus();
  } else if (tipo === "link") {
    ir("vencido", { trocar: true });
  } else if (tipo === "sessao") {
    conta = null;
    ir("entrar", { trocar: true });
    entrada("falha").innerHTML = aviso(
      "Sua sessão terminou. Entre de novo para guardar a mudança.",
    );
  } else falhar("servidor");
}

/** Opens the account. Answers on the device fill an account without a plan. */
async function abrirConta(dados) {
  conta = dados;
  email = "";
  if (!conta.respostas && completo(respostas)) {
    const corpo = { respostas };
    conta = (await api("PUT", "plano", corpo).catch(() => ({ conta }))).conta;
  }
  ir("inicio", { trocar: true });
}
function esquecerRespostas() {
  respostas = limpar(VAZIO);
  guardar();
}

const ENVIOS = {
  conta: (form, botao) =>
    enviar(botao, "Criando conta…", async () => {
      const { conta: nova } = await api("POST", "conta", {
        email,
        senha: form.elements.senha.value,
        aceite: form.elements.aceite.checked,
        respostas,
      });
      await abrirConta(nova);
    }),
  entrar: (form, botao) =>
    enviar(botao, "Entrando…", async () => {
      const senha = form.elements.senha.value;
      await abrirConta((await api("POST", "entrar", { email, senha })).conta);
    }),
  esqueci: (_, botao) =>
    enviar(botao, "Enviando…", async () => {
      await api("POST", "senha", { email });
      ir("enviado");
    }),
  redefinir: (form, botao) =>
    enviar(botao, "Salvando…", async () => {
      const senha = form.elements.senha.value;
      const dados = await api("POST", "redefinir", { chave, senha });
      await abrirConta(dados.conta);
    }),
};

// ---- Events ----

function seguir() {
  const volta = history.state?.volta;
  const ordem = perguntas();
  const proxima = ordem[ordem.indexOf(tela) + 1];
  if (volta) return ir(permitida(volta), { trocar: true });
  if (proxima) return ir(proxima);
  // Someone signed in without a plan already has where to keep it.
  ir(conta && !conta.respostas ? "inicio" : "plano");
}

app.addEventListener("change", ({ target }) => {
  if (target.name === "plantas")
    respostas.plantas = [...app.querySelectorAll("[name=plantas]:checked")].map(
      (i) => i.value,
    );
  else if (target.name === "luz") respostas.luz = target.value;
  else if (target.name === "dia") {
    respostas.dia = target.value === "" ? null : Number(target.value);
    app.querySelector(".principal").textContent = "Continuar";
  } else return;
  respostas = limpar(respostas);
  guardar();
  document.getElementById("erro-pergunta").textContent = "";
  // The last question may stop being useful, which changes the total.
  const barra = app.querySelector(".topo");
  barra.querySelector(".barra").remove();
  barra.querySelector(".conta-passos").remove();
  barra.insertAdjacentHTML("beforeend", progresso());
});

app.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const form = evento.target;
  if (ENVIOS[tela]) {
    if (validar(form)) ENVIOS[tela](form, form.querySelector(".principal"));
    return;
  }
  const falta = {
    plantas: !respostas.plantas.length && "Marque ao menos uma planta.",
    luz: !respostas.luz && "Escolha a opção mais próxima.",
  }[tela];
  if (!falta) return seguirOuGuardar();
  const alvo = document.getElementById("erro-pergunta");
  alvo.setAttribute("role", "alert");
  alvo.textContent = falta;
  form.querySelector("input").focus();
});

/** Signed in: the answers go straight to the account. */
async function seguirOuGuardar() {
  seguir();
  if (tela !== "inicio" || !conta || !completo(respostas)) return;
  try {
    conta = (await api("PUT", "plano", { respostas })).conta;
    esquecerRespostas();
  } catch (e) {
    if (e.tipo === "sessao") return recusa("sessao");
    // The answers stay on the device and the notice offers to send them.
  }
  desenhar({ foco: false });
}

const ACOES = {
  voltar: () => voltar(history.state?.volta ?? ANTERIOR[tela]()),
  recomecar: () => {
    esquecerRespostas();
    ir("entrada", { trocar: true });
  },
  reenviar: (botao) =>
    enviar(botao, "Enviando…", async () => {
      await api("POST", "senha", { email });
      botao.textContent = "Enviar de novo";
      document.getElementById("falha").innerHTML = aviso(
        "Enviamos outro link.",
      );
    }),
  criar: () => ir(completo(respostas) ? "conta" : "plantas"),
  politica: () => document.getElementById("politica").showModal(),
  ver: (botao) => {
    const entrada = document.getElementById("senha");
    const mostra = entrada.type === "password";
    entrada.type = mostra ? "text" : "password";
    botao.firstChild.textContent = mostra ? "Ocultar" : "Mostrar";
  },
  sair: (botao) =>
    enviar(botao, "Saindo…", async () => {
      await api("POST", "sair");
      conta = null;
      ir("entrada", { trocar: true });
    }),
  manter: () => {
    esquecerRespostas();
    desenhar();
  },
  "usar-novas": (botao) =>
    enviar(botao, "Salvando…", async () => {
      conta = (await api("PUT", "plano", { respostas })).conta;
      esquecerRespostas();
      desenhar();
    }),
};
app.addEventListener("click", ({ target }) => {
  const botao = target.closest("button");
  if (!botao) return;
  const { ir: destino, mudar, acao } = botao.dataset;
  const digitado = document.getElementById("email");
  if (digitado) email = digitado.value.trim();
  if (destino) ir(destino);
  else if (mudar) {
    // Editing the plan of the account starts from a copy of it.
    if (conta?.respostas) respostas = limpar(conta.respostas);
    ir(mudar, { volta: tela });
  } else if (acao) ACOES[acao](botao);
});

// ---- Opening ----

desenhar();
try {
  conta = (await api("GET", "eu")).conta;
} catch {
  // The questions and the plan kept on the device still work.
  semServidor = true;
}
abertura = "pronta";
if (chave) {
  // The key leaves the address bar so that it is not shared or kept.
  history.replaceState({ tela: "redefinir" }, "", location.pathname);
  tela = "redefinir";
} else if (conta) {
  tela = "inicio";
} else {
  retomou = Boolean(tela) && tela !== "inicio";
  tela = permitida(tela ?? "entrada");
}
if (!chave) history.replaceState({ tela }, "", "#" + tela);
desenhar({ foco: false });
