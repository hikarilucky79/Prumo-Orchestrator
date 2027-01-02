import { expect, test, type Page } from "@playwright/test";
import {
  failures,
  measure,
  measureWeb,
  webFailures,
} from "../benchmarks/design/measure.mjs";

async function run(page: Page, body: string) {
  await page.setContent(
    `<!doctype html><style>
      body { background: #fff; color: #111; font: 16px sans-serif }
      button, input, a.box { min-height: 32px; min-width: 32px }
      :focus-visible { outline: 3px solid #0044cc }
    </style>${body}`,
  );
  return measure(page, await page.context().newPage());
}

test("medidor aprova a página correta", async ({ page }) => {
  const m = await run(
    page,
    `<h1>Pedidos</h1><p>Veja a <a href="#a">ajuda do pedido</a> antes.</p>
     <label>Busca <input placeholder="Número"></label>
     <label style="display:inline-block;padding:6px"><input type="checkbox" style="min-height:0;min-width:0"> Só atrasados</label>
     <p style="color:#949494;font-size:24px">Texto grande a 3,03</p>
     <button disabled style="color:#ddd">Inativo</button>
     <label style="color:#ddd"><input type="radio" disabled> Opção inativa</label>
     <button style="all:unset;outline:revert;width:23.97px;height:24px">o</button>
     <button>Filtrar</button>`,
  );
  expect(m.contrast.failures).toEqual([]);
  expect(m.targets.failures).toEqual([]);
  expect(m.targets.exceptions).toHaveLength(1);
  expect(m.focus).toEqual({ checked: 5, failures: [], unreached: [] });
  expect(failures(m)).toBe(0);
});

test("medidor acha cada defeito plantado", async ({ page }) => {
  const m = await run(
    page,
    `<p id="fraco" style="color:#999">Texto fraco</p>
     <p id="apagado" style="opacity:.4">Texto transparente</p>
     <p id="medio" style="color:#949494">Mesmo cinza em 16 px</p>
     <div style="position:relative;height:40px">
       <div style="position:absolute;inset:0;background:#222"></div>
       <span id="sobre" style="position:absolute;left:0;top:0">Sobre barra</span>
     </div>
     <input id="dica" placeholder="Dica fraca" class="dica">
     <style>.dica::placeholder { color: #bbb }</style>
     <p id="foto" style="background:linear-gradient(#000,#fff)">Gradiente</p>
     <style>#css::before { content: "Previsão "; color: #aaa }</style>
     <p id="css">30/12</p>
     <style>#solto::after { content: "novo"; position: absolute }</style>
     <p id="solto">Item</p>
     <button id="mini" style="all:unset;width:20px;height:20px">x</button>
     <button id="semfoco" style="outline:none">Sem foco</button>
     <button id="quase" style="outline-color:#fafafa">Foco claro</button>
     <div style="width:3000px">Largo</div>`,
  );
  const weak = m.contrast.failures.map((f) => f.element.split(" ")[0]);
  expect(weak).toEqual([
    "p#fraco",
    "p#apagado",
    "p#medio",
    "span#sobre",
    "input#dica",
    "p#css",
  ]);
  expect(m.contrast.unmeasured).toEqual([
    'p#foto "Gradiente": fundo com imagem ou gradiente',
    'p#solto "Item": texto em ::after',
  ]);
  expect(m.targets.failures).toEqual([
    { element: 'button#mini "x"', size: "20x20" },
  ]);
  expect(m.focus.failures).toEqual([
    'button "x"',
    'button "Sem foco"',
    'button "Foco claro"',
  ]);
  expect(m.overflow).toBe(true);
});

test("medidor acusa controle que o Tab não alcança", async ({ page }) => {
  const m = await run(
    page,
    `<button id="um">Um</button>
     <button onfocus="um.focus()">Preso</button>`,
  );
  expect(m.focus.checked).toBe(1);
  expect(m.focus.unreached).toHaveLength(1);
  expect(m.focus.unreached[0]).toContain("onfocus");
  expect(failures(m)).toBe(1);
});

const words = (count: number) => "palavra ".repeat(count).trim();
const web = async (page: Page, html: string, isPublic = true) => {
  await page.setContent(
    `<!doctype html><html lang="pt-BR">${html.replaceAll("LONGO", words(40))}`,
  );
  return measureWeb(page, { isPublic });
};
const head = `<title>Oficina</title><meta name="description" content="Conserto">`;
const frame = (main: string) =>
  `${head}<style>body { font: 16px/1.5 monospace; margin: 0 }</style>
   <header><nav><a href="#a">Início</a></nav></header>
   <main>${main}</main><footer>Fim</footer>`;

test("medidor web aprova a página correta", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  const m = await web(
    page,
    frame(`<h1>Oficina</h1><p style="width:65ch">LONGO</p>
      <h2>Preço</h2><p style="width:20ch">Texto curto de um cartão</p>
      <label style="cursor:pointer"><input type="checkbox"> Aceito</label>
      <button style="cursor:pointer"><span>Ok</span></button>
      <img alt="" width="1" height="1" src="data:,">`),
  );
  expect(m).toEqual({
    lines: { checked: 2, short: 1, failures: [] },
    page: [],
    mouseOnly: [],
  });
  expect(webFailures(m)).toBe(0);
});

test("medidor web acha cada defeito plantado", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const m = await web(
    page,
    `<title> </title><style>body { font: 16px/1.5 monospace }</style>
     <h1>Um</h1><h1>Dois</h1><h4>Pulou</h4>
     <p id="longa" style="width:90ch">LONGO</p>
     <p id="estreita" style="width:30ch">LONGO</p>
     <div id="mouse" style="cursor:pointer"><b>Abrir</b></div>
     <img id="foto" src="data:,">`,
  );
  expect(
    m.lines.failures.map((f) => [f.element.split(" ")[0], f.rule]),
  ).toEqual([
    ["p#longa", "até 75"],
    ["p#estreita", "ao menos 45"],
  ]);
  expect(m.page).toEqual([
    "sem título",
    "sem descrição",
    "2 h1 visíveis",
    "título h4 depois de h1",
    "main: 0",
    "sem header",
    "sem nav",
    "sem footer",
    "img#foto sem alt",
    "img#foto sem width e height",
  ]);
  expect(m.mouseOnly).toEqual(['div#mouse "Abrir"']);
  expect(webFailures(m)).toBe(13);
});

test("medidor web: tela estreita e página interna têm regras próprias", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const body = `<h1>Painel</h1><p>LONGO</p><p id="mini" style="font-size:12px">LONGO</p>`;
  const narrow = await web(page, frame(body), false);
  expect(narrow.lines.failures.map((f) => f.rule)).toEqual([
    "fonte de 16 px ou mais",
  ]);
  // An internal page needs noindex, not a description or public landmarks.
  expect(narrow.page).toEqual(["página interna sem noindex"]);
  const inner = await web(
    page,
    `<title>Painel</title><meta name="robots" content="noindex">
     <main><h1>Painel</h1></main>`,
    false,
  );
  expect(inner.page).toEqual([]);
});
