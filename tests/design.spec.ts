import { expect, test, type Page } from "@playwright/test";
import { failures, measure } from "../benchmarks/design/measure.mjs";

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
