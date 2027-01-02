const $ = (selector) => document.querySelector(selector);
// This space and this hyphen keep the number on one line.
const PHONE = "(11)\u00a05550\u20110100";
const CALL = "tel:" + PHONE.replace(/\D/g, "");
const form = $("form");
const slots = $("#horarios");
let chosen = "";

const pick = form.elements.defeito;
const button = form.querySelector(".send button");
const service = (key) => {
  const [name, time, price] = $(`[data-service="${key}"]`).children;
  return [name, time, price].map((cell) => cell.textContent);
};
const weekday = (day, options) =>
  new Date(day + "T12:00").toLocaleDateString("pt-BR", options);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const dayName = (day) =>
  capital(weekday(day, { weekday: "long" }).replace("-feira", ""));
const dayDate = (day) => weekday(day, { day: "numeric", month: "long" });

/** The drawing, the ticket and the form always show the same service. */
function show(key) {
  const [name, time, price] = service(key);
  $("#bilhete-titulo").textContent = `${name}: ${price}`;
  const when = time[0].toLowerCase() + time.slice(1);
  $("#bilhete-prazo").textContent =
    key === "nao-sei"
      ? `Pronto ${when}. Você decide depois.`
      : `Pronta ${when}. A peça é à parte.`;
  pick.value = key;
  for (const radio of document.getElementsByName("parte"))
    radio.checked = radio.value === key;
  summary();
}
function summary(missing = []) {
  const [name, , price] = service(pick.value);
  const [day, hour] = chosen.split(" ");
  const line = $("#resumo");
  line.classList.toggle("error", missing.length > 0);
  if (slots.hasAttribute("aria-busy"))
    line.textContent = "Os horários estão carregando.";
  else if (missing.length)
    line.textContent = `Confira: ${new Intl.ListFormat("pt-BR").format(missing)}.`;
  else
    line.textContent = chosen
      ? `${dayName(day)}, ${dayDate(day)}, às ${hour}. ${name}: ${price}.`
      : "Escolha um horário acima.";
}

/** Without times there is nothing to book: the phone is the way out. */
function message(text, action) {
  const box = document.createElement("div");
  box.className = "message";
  const p = document.createElement("p");
  p.textContent = text;
  box.append(p);
  const actions = document.createElement("div");
  actions.className = "actions";
  const call = document.createElement("a");
  call.className = action ? "button" : "button main";
  call.href = CALL;
  if (!action) box.classList.add("full");
  call.textContent = `Ligar para ${PHONE}`;
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button main";
    button.textContent = "Tentar de novo";
    button.addEventListener("click", action);
    box.classList.add("bad");
    actions.append(button);
  }
  actions.append(call);
  box.append(actions);
  return box;
}

async function loadSlots({ focus = false } = {}) {
  slots.setAttribute("aria-busy", "true");
  let content;
  let open = false;
  try {
    const response = await fetch("/api/horarios");
    if (!response.ok) throw Error(String(response.status));
    const days = await response.json();
    open = days.some((d) => d.horas.some((h) => h.livre));
    content = open
      ? days.map(dayField)
      : [
          message(
            "Não há horário livre nesta semana. Ligue para combinar outro dia.",
          ),
        ];
    if (!days.some((d) => d.horas.some((h) => h.livre && is(d, h))))
      chosen = "";
  } catch {
    content = [
      message(
        "Não foi possível carregar os horários. Tente de novo ou agende por telefone.",
        () => loadSlots({ focus: true }),
      ),
    ];
  }
  slots.replaceChildren(...content);
  slots.removeAttribute("aria-busy");
  // The button at the top never promises a booking that cannot happen.
  const top = $(".ticket .button");
  const full = content[0].classList.contains("full");
  top.href = full ? CALL : "#agendar";
  top.textContent = full ? "Ligar para agendar" : "Agendar conserto";
  // What was typed stays in the hidden fields.
  $("#dados").hidden = $("#envio").hidden = !open;
  button.removeAttribute("aria-disabled");
  button.textContent = "Agendar conserto";
  summary();
  if (focus) slots.querySelector("input:enabled, button")?.focus();
}
const is = (d, h) => chosen === `${d.dia} ${h.hora}`;
function dayField(d) {
  const set = document.createElement("fieldset");
  const legend = document.createElement("legend");
  const name = document.createElement("b");
  name.textContent = dayName(d.dia);
  const date = document.createElement("span");
  date.className = "muted";
  date.textContent = dayDate(d.dia);
  legend.append(name, document.createElement("br"), date);
  const times = document.createElement("div");
  times.className = "times";
  for (const h of d.horas) {
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "horario";
    radio.className = "hidden-control";
    radio.value = `${d.dia} ${h.hora}`;
    radio.id = `h-${d.dia}-${h.hora}`;
    radio.disabled = !h.livre;
    radio.checked = h.livre && is(d, h);
    const label = document.createElement("label");
    label.htmlFor = radio.id;
    label.textContent = h.hora;
    if (!h.livre) label.title = "Ocupado";
    times.append(radio, label);
  }
  set.append(legend, times);
  return set;
}

const problems = {
  horario: () => (chosen ? "" : "Escolha um horário."),
  nome: () => (form.nome.value.trim() ? "" : "Informe seu nome."),
  telefone: () => {
    const digits = form.telefone.value.replace(/\D/g, "").length;
    if (!digits) return "Informe um telefone.";
    return digits === 10 || digits === 11
      ? ""
      : "Confira o telefone: são 10 ou 11 números, com DDD.";
  },
};
function check(field) {
  const text = problems[field]();
  const error = $(`#${field}-erro`);
  error.textContent = text;
  error.hidden = !text;
  if (field === "horario") {
    slots.classList.toggle("wrong", !!text);
    for (const radio of slots.querySelectorAll("input"))
      if (text) radio.setAttribute("aria-describedby", error.id);
      else radio.removeAttribute("aria-describedby");
  } else form[field].setAttribute("aria-invalid", String(!!text));
  return !text;
}

function fail(text) {
  $("#falha").replaceChildren(text);
  $("#falha").hidden = !text;
}
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.getAttribute("aria-disabled")) return;
  fail("");
  const wrong = Object.keys(problems).filter((field) => !check(field));
  const names = { horario: "horário", nome: "nome", telefone: "telefone" };
  summary(wrong.map((field) => names[field]));
  if (wrong.length) {
    const first =
      wrong[0] === "horario"
        ? slots.querySelector("input:enabled, button")
        : form[wrong[0]];
    return first?.focus();
  }
  const [dia, hora] = chosen.split(" ");
  const sent = { defeito: pick.value, nome: form.nome.value.trim() };
  button.setAttribute("aria-disabled", "true");
  button.textContent = "Agendando…";
  try {
    const response = await fetch("/api/agendamentos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...sent,
        dia,
        hora,
        telefone: form.telefone.value,
      }),
    });
    if (response.status === 409) {
      fail(`O horário das ${hora} acabou de ser ocupado. Escolha outro.`);
      chosen = "";
      await loadSlots({ focus: true });
      return;
    }
    if (!response.ok) throw Error(String(response.status));
    done(dia, hora, sent);
  } catch {
    button.textContent = "Tentar de novo";
    fail(
      `Não foi possível agendar agora. Seus dados continuam aqui. Tente de novo ou ligue para ${PHONE}.`,
    );
  } finally {
    button.removeAttribute("aria-disabled");
  }
});
function done(dia, hora, { defeito, nome }) {
  const [name, time, price] = service(defeito);
  const ready = time[0].toLowerCase() + time.slice(1);
  const cost =
    defeito === "nao-sei"
      ? `${name}: ${price.toLowerCase()}, pronto ${ready}.`
      : `${name}: ${price} de mão de obra, peça à parte. Pronta ${ready}.`;
  const box = document.createElement("div");
  box.className = "message done";
  box.tabIndex = -1;
  const title = document.createElement("h3");
  title.textContent = `Agendado para ${dayName(dia).toLowerCase()}, ${dayDate(dia)}, às ${hora}`;
  const text = document.createElement("p");
  text.textContent = `${nome}, traga a bicicleta à Rua das Palmeiras, 120. ${cost} Para mudar, ligue para ${PHONE}.`;
  box.append(title, text);
  $("#agendar-titulo").textContent = "Esperamos você";
  form.replaceWith(box);
  // The top of the page no longer offers what is already done.
  $("#titulo").textContent = "Seu conserto está agendado";
  $("#bilhete-titulo").textContent =
    `Agendado: ${dayName(dia).toLowerCase()}, ${hora}`;
  $("#bilhete-prazo").textContent = cost;
  $(".ticket .button").textContent = "Ver agendamento";
  $(".parts").hidden = $(".spots").hidden = true;
  box.focus();
}

document
  .querySelector(".parts")
  .addEventListener("change", (e) => show(e.target.value));
pick.addEventListener("change", () => show(pick.value));
slots.addEventListener("change", (e) => {
  chosen = e.target.value;
  check("horario");
  summary();
});
for (const field of ["nome", "telefone"])
  form[field].addEventListener("blur", () => {
    if (form[field].value || form[field].hasAttribute("aria-invalid"))
      check(field);
  });
// The browser may restore an earlier choice when going back.
show(document.querySelector("[name=parte]:checked")?.value ?? pick.value);
await loadSlots();
