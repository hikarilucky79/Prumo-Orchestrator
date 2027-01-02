const $ = (selector) => document.querySelector(selector);
const STAGES = ["Recebida", "Conserto", "Esperando peça", "Pronta"];
const main = $("#ordens");
const wide = matchMedia("(min-width: 64rem)");
const address = new URLSearchParams(location.search);

let orders = null;
let today = "";
let failed = false;
let open = null;
let view = ["fila", "quadro", "tabela"].includes(address.get("ver"))
  ? address.get("ver")
  : "fila";
let filter = address.get("filtro") ?? "todas";

/** Creates an element; children are text or nodes, never HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props))
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (value !== undefined && value !== false)
      el.setAttribute(key, value === true ? "" : value);
  el.append(...children.filter((c) => c !== undefined && c !== ""));
  return el;
}

const late = (o) => o.prazo < today && !o.avisado;
const isToday = (o) => o.prazo === today && !o.avisado;
const FILTERS = {
  atrasadas: { text: "fora do prazo", test: late },
  hoje: { text: "saem hoje", test: isToday },
  peca: {
    text: "esperando peça",
    test: (o) => o.etapa === "Esperando peça",
  },
  todas: { text: "na oficina", test: () => true },
};
if (!FILTERS[filter]) filter = "todas";

const money = (value) =>
  value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
const noon = (day) => new Date(day + "T12:00");
function when(o) {
  const days = Math.round((noon(o.prazo) - noon(today)) / 864e5);
  const near = { "-1": "ontem", 0: "hoje", 1: "amanhã" }[days];
  const text =
    near ??
    noon(o.prazo).toLocaleDateString("pt-BR", {
      day: "numeric",
      month: "short",
      ...(days > 0 && days < 7 ? { weekday: "short" } : {}),
    });
  return o.hora ? `${text}, ${o.hora}` : text;
}
const deadline = (o) =>
  h(
    "span",
    { class: "due" + (late(o) ? " late-text" : "") },
    `Prazo: ${when(o)}`,
  );

// First what only needs a call; last what depends on a supplier.
const READY = ["Pronta", "Conserto", "Recebida", "Esperando peça"];
/** One order for the three views, so the first to solve never changes. */
const byUrgency = (list) => {
  const key = (o) =>
    [
      o.avisado ? 2 : late(o) ? 0 : 1,
      late(o) ? READY.indexOf(o.etapa) : o.prazo,
      o.hora.padStart(3, "0"),
    ].join(" ");
  return list.toSorted((a, b) => key(a).localeCompare(key(b)));
};

/** What moves each order forward. A part that is missing has no step here. */
function nextStep(o) {
  if (o.avisado) return null;
  return {
    Recebida: {
      text: "Começar",
      change: { etapa: "Conserto" },
      done: "em conserto",
    },
    Conserto: {
      text: "Marcar pronta",
      change: { etapa: "Pronta" },
      done: "pronta. Falta avisar o cliente",
    },
    "Esperando peça": {
      text: "Peça chegou",
      change: { etapa: "Conserto" },
      done: "em conserto",
    },
    Pronta: {
      text: "Marcar avisado",
      change: { avisado: true },
      done: "com cliente avisado",
    },
  }[o.etapa];
}

function notice(text, { bad = false, label, act } = {}) {
  const box = $("#aviso");
  box.classList.toggle("bad", bad);
  box.replaceChildren(
    ...(text ? [h("span", {}, text)] : []),
    ...(act
      ? [h("button", { class: "button", type: "button", onclick: act }, label)]
      : []),
  );
}

async function save(o, change, done) {
  const before = Object.fromEntries(
    Object.keys({ ...change, ...("prazo" in change ? { hora: "" } : {}) }).map(
      (key) => [key, o[key]],
    ),
  );
  try {
    const response = await fetch("/api/ordens", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: o.id, ...change }),
    });
    if (!response.ok) throw Error(String(response.status));
    Object.assign(o, await response.json());
    draw();
    focusOrder(o.id);
    notice(`${o.bicicleta}: ${done}.`, {
      label: "Desfazer",
      act: () => save(o, before, "mudança desfeita"),
    });
  } catch {
    notice(`Não foi possível salvar ${o.bicicleta}. Nada mudou.`, {
      bad: true,
      label: "Tentar de novo",
      act: () => save(o, change, done),
    });
  }
}
/** The list is drawn again after a change: keep the keyboard where it was. */
function focusOrder(id) {
  const row = main.querySelector(`[data-order="${id}"]`);
  (row?.querySelector(".step, .open-order") ?? $("#conteudo")).focus();
}

/** A ready bicycle needs a call: the number comes with the step. */
const call = (o) =>
  o.etapa === "Pronta" && !o.avisado
    ? h(
        "a",
        { class: "call", href: `tel:${o.telefone}` },
        `Ligar para ${o.cliente.split(" ")[0]}: ${o.telefone}`,
      )
    : "";

function stepButton(o, first = false) {
  const step = nextStep(o);
  if (!step) return h("span", { class: "muted" }, "Cliente avisado");
  return h(
    "button",
    {
      class: "button step" + (first ? " main" : ""),
      type: "button",
      "aria-label": `${step.text}: ${o.bicicleta}, ${o.cliente}`,
      onclick: () => save(o, step.change, step.done),
    },
    step.text,
  );
}

/** The date field follows the browser language; the words do not. */
const spelled = (day) =>
  day
    ? noon(day).toLocaleDateString("pt-BR", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : "";
function details(o, heading) {
  const first = o.prazo < today ? today : o.prazo;
  return h(
    "div",
    { class: "details", id: "detalhe" },
    heading ? h("h2", {}, `${o.bicicleta}, nº ${o.id}`) : "",
    h(
      "dl",
      {},
      ...[
        ["Cliente", o.cliente],
        ["Defeito", o.defeito],
        ["Etapa", o.avisado ? "Pronta, cliente avisado" : o.etapa],
        ["Prazo", h("span", { class: late(o) ? "late-text" : false }, when(o))],
        ["Valor", money(o.valor)],
        ["Telefone", h("a", { href: `tel:${o.telefone}` }, o.telefone)],
      ].flatMap(([name, value]) => [h("dt", {}, name), h("dd", {}, value)]),
    ),
    h(
      "form",
      {
        class: "deadline",
        onsubmit: (e) => {
          e.preventDefault();
          const day = e.target.elements.prazo.value;
          if (day) save(o, { prazo: day }, "prazo mudado");
        },
      },
      h(
        "label",
        {},
        "Novo prazo",
        h("input", {
          type: "date",
          name: "prazo",
          value: first,
          min: today,
          required: true,
          oninput: (e) => {
            $("#por-extenso").textContent = spelled(e.target.value);
          },
        }),
      ),
      h("button", { class: "button" }, "Mudar prazo"),
      h("span", { class: "muted", id: "por-extenso" }, spelled(first)),
    ),
  );
}

function queue(list) {
  const groups = [
    ["Fora do prazo", list.filter(late)],
    ["Saem hoje", list.filter(isToday)],
    ["No prazo", list.filter((o) => o.prazo > today && !o.avisado)],
    ["Esperando o cliente buscar", list.filter((o) => o.avisado)],
  ].filter(([, items]) => items.length);
  const first = groups[0]?.[1][0];
  if (!list.some((o) => o.id === open)) open = wide.matches ? first?.id : null;
  const row = (o) =>
    h(
      "li",
      { class: "order" + (o.id === open ? " open" : ""), "data-order": o.id },
      h(
        "button",
        {
          class: "open-order",
          type: "button",
          "aria-expanded": String(o.id === open),
          "aria-controls": o.id === open ? "detalhe" : undefined,
          onclick: () => {
            open = o.id === open && !wide.matches ? null : o.id;
            draw();
            main.querySelector(`[data-order="${o.id}"] .open-order`).focus();
          },
        },
        h("b", {}, o.bicicleta),
        h("span", {}, o.cliente),
        h("span", { class: "muted" }, `${o.defeito}. ${o.etapa}`),
        deadline(o),
        h("span", { class: "more" }, o.id === open ? "Fechar" : "Detalhes"),
      ),
      stepButton(o, o === first),
      // The open order already shows the number beside the list.
      wide.matches && o.id === open ? "" : call(o),
      !wide.matches && o.id === open ? details(o) : "",
    );
  const chosen = list.find((o) => o.id === open);
  return h(
    "div",
    { class: "queue" },
    h(
      "div",
      {},
      ...groups.map(([title, items]) =>
        h(
          "section",
          { class: title === "Fora do prazo" ? "group late" : "group" },
          h("h2", {}, title),
          h("ul", {}, ...items.map(row)),
        ),
      ),
    ),
    wide.matches && chosen
      ? h("aside", { "aria-label": "Ordem escolhida" }, details(chosen, true))
      : "",
  );
}

const board = (list) =>
  h(
    "div",
    { class: "board" },
    ...STAGES.map((stage) => {
      const items = list.filter((o) => o.etapa === stage);
      return h(
        "section",
        {},
        h(
          "h2",
          {},
          stage,
          h("span", { class: "number" }, String(items.length)),
        ),
        items.length
          ? h(
              "ul",
              {},
              ...items.map((o) =>
                h(
                  "li",
                  {
                    class: "card" + (late(o) ? " late" : ""),
                    "data-order": o.id,
                  },
                  h("b", {}, o.bicicleta),
                  h("span", {}, o.defeito),
                  h("span", { class: "muted" }, o.cliente),
                  deadline(o),
                  call(o),
                  stepButton(o, o === list[0]),
                ),
              ),
            )
          : h("p", { class: "muted" }, "Nenhuma"),
      );
    }),
  );

const COLUMNS = [
  "Bicicleta",
  "Prazo",
  "Próximo passo",
  "Cliente",
  "Telefone",
  "Defeito",
  "Etapa",
  "Nº",
];
const table = (list) =>
  h(
    "div",
    {},
    h("p", { class: "hint" }, "Role a tabela para o lado para ver tudo."),
    grid(list),
  );
const grid = (list) =>
  h(
    "div",
    {
      class: "scroll",
      tabindex: "0",
      role: "region",
      "aria-label": "Tabela de ordens, com rolagem lateral",
    },
    h(
      "table",
      {},
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          ...COLUMNS.map((name) => h("th", { scope: "col" }, name)),
          h("th", { scope: "col", class: "right" }, "Valor"),
        ),
      ),
      h(
        "tbody",
        {},
        ...list.map((o) =>
          h(
            "tr",
            { class: late(o) ? "late" : false, "data-order": o.id },
            h(
              "th",
              { scope: "row" },
              o.bicicleta,
              h("span", { class: "due-below" }, when(o)),
            ),
            h("td", { class: late(o) ? "late-text" : false }, when(o)),
            h("td", {}, stepButton(o, o === list[0])),
            h("td", {}, o.cliente),
            h(
              "td",
              {},
              h("a", { class: "call", href: `tel:${o.telefone}` }, o.telefone),
            ),
            h("td", {}, o.defeito),
            h("td", {}, o.etapa),
            h("td", { class: "number" }, String(o.id)),
            h("td", { class: "number right" }, money(o.valor)),
          ),
        ),
      ),
    ),
  );

function setFilter(key) {
  filter = key;
  remember();
  draw();
  $(`#totais [data-filter="${key}"]`).focus();
}
function totals() {
  const due = orders.reduce((sum, o) => sum + o.valor, 0);
  return Object.entries(FILTERS).map(([key, { text, test }]) => {
    const count = orders.filter(test).length;
    return h(
      "button",
      {
        type: "button",
        class: key === "atrasadas" && count ? "late" : false,
        "data-filter": key,
        "aria-pressed": String(filter === key),
        onclick: () => setFilter(key),
      },
      h("b", { class: "number" }, String(count)),
      text + (key === "todas" ? `, ${money(due)} a receber` : ""),
    );
  });
}

function heading() {
  if (!orders?.length) return "Ordens de serviço";
  const count = orders.filter(late).length;
  if (!count) return "Nada fora do prazo";
  return count === 1
    ? "1 bicicleta fora do prazo"
    : `${count} bicicletas fora do prazo`;
}

function draw() {
  $("#titulo").textContent = heading();
  $(".controls").hidden = !orders?.length;
  const loading = !orders && !failed;
  main.setAttribute("aria-busy", String(loading));
  if (loading) {
    $(".controls").hidden = false;
    main.replaceChildren(
      h(
        "div",
        { class: "loading" },
        h("p", { class: "muted", role: "status" }, "Carregando as ordens…"),
        ...Array.from({ length: 5 }, () => h("span")),
      ),
    );
    return;
  }
  if (failed) {
    main.replaceChildren(
      h(
        "div",
        { class: "message bad", role: "alert" },
        h("p", {}, "Não foi possível carregar as ordens."),
        h(
          "button",
          { class: "button main", type: "button", onclick: retry },
          "Tentar de novo",
        ),
      ),
    );
    return;
  }
  if (!orders.length) {
    main.replaceChildren(
      h(
        "div",
        { class: "message" },
        h(
          "p",
          {},
          "Nenhuma bicicleta na oficina. A próxima que entrar aparece aqui.",
        ),
      ),
    );
    return;
  }
  $("#totais").replaceChildren(...totals());
  const list = byUrgency(orders.filter(FILTERS[filter].test));
  main.replaceChildren(
    list.length
      ? { fila: queue, quadro: board, tabela: table }[view](list)
      : h(
          "div",
          { class: "message" },
          h("p", {}, "Nenhuma ordem neste filtro."),
          h(
            "button",
            {
              class: "button",
              type: "button",
              onclick: () => setFilter("todas"),
            },
            "Ver todas",
          ),
        ),
  );
}

/** The button pressed is gone: leave the keyboard at the new content. */
async function retry() {
  await load();
  (main.querySelector("[role=alert] button") ?? $("#conteudo")).focus();
}
async function load() {
  notice("");
  $("#atualizado").textContent = "Carregando…";
  orders = null;
  failed = false;
  draw();
  try {
    const response = await fetch("/api/ordens");
    if (!response.ok) throw Error(String(response.status));
    const data = await response.json();
    orders = data.ordens;
    today = data.atualizado.slice(0, 10);
    $("#atualizado").textContent = new Date(data.atualizado).toLocaleString(
      "pt-BR",
      {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      },
    );
  } catch {
    failed = true;
    $("#atualizado").textContent = "Não atualizado";
  }
  draw();
}

function remember() {
  const url = new URL(location.href);
  url.searchParams.set("ver", view);
  url.searchParams.set("filtro", filter);
  history.replaceState(null, "", url);
}
$(`#v-${view}`).checked = true;
$(".views").addEventListener("change", (e) => {
  view = e.target.value;
  remember();
  draw();
});
$("#atualizar").addEventListener("click", () => load());
wide.addEventListener("change", () => orders && draw());
await load();
