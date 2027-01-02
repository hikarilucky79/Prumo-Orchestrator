// Measures a rendered page: text contrast, target size and visible focus.
// What cannot be measured is listed apart and never counted as approved.
//
// Known limits: the background is read at the centre of each line of text, and
// text inside images, or in CSS boxes out of the flow, is not measured.

const FOCUSABLE =
  'a[href],button,input:not([type="hidden"]),select,textarea,summary,' +
  '[role="button"],[role="link"],[role="tab"],[tabindex]:not([tabindex="-1"])';

/** Runs in the browser. */
function inspect(focusable) {
  const canvas = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  const rgba = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = "transparent";
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const light = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const over = (top, under) =>
    [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const opacity = (el) => {
    let value = 1;
    for (let e = el; e; e = e.parentElement)
      value *= Number(getComputedStyle(e).opacity);
    return value;
  };
  const label = (el) => {
    const name =
      el.getAttribute("aria-label") ||
      el.labels?.[0]?.textContent ||
      el.textContent ||
      el.getAttribute("placeholder") ||
      "";
    const id = el.id ? "#" + el.id : "";
    return (
      el.tagName.toLowerCase() +
      id +
      " " +
      JSON.stringify(name.replace(/\s+/g, " ").trim().slice(0, 50))
    );
  };
  const shown = (el) =>
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const clipped = (el) => {
    const r = el.getBoundingClientRect();
    return (
      r.width <= 1 ||
      r.height <= 1 ||
      r.right + scrollX <= 0 ||
      r.bottom + scrollY <= 0
    );
  };

  /** Colour under a point, from the element down to the page, or null. */
  const background = (el, x, y) => {
    let stack = document.elementsFromPoint(x, y);
    const at = stack.indexOf(el);
    if (at >= 0) stack = stack.slice(at);
    else {
      stack = [];
      for (let e = el; e; e = e.parentElement) stack.push(e);
    }
    const layers = [];
    for (const e of stack) {
      const style = getComputedStyle(e);
      if (/^(img|canvas|video|picture|iframe)$/i.test(e.tagName)) return null;
      const shape = e instanceof SVGGeometryElement;
      if (!shape && style.backgroundImage !== "none") return null;
      if (shape && style.fill.startsWith("url")) return null;
      const color = rgba(
        shape
          ? style.fill === "none"
            ? "transparent"
            : style.fill
          : style.backgroundColor,
      );
      color[3] *= opacity(e);
      if (color[3] > 0) layers.push(color);
      if (color[3] >= 0.999) break;
    }
    return layers.reduceRight(
      (under, top) => over(top, under),
      [255, 255, 255],
    );
  };

  const contrast = { checked: 0, failures: [], unmeasured: [] };
  const check = (el, rect, color, text, style = getComputedStyle(el)) => {
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const under = background(el, x, y);
    if (!under) {
      contrast.unmeasured.push(label(el) + ": fundo com imagem ou gradiente");
      return;
    }
    const top = rgba(color);
    top[3] *= opacity(el);
    const [a, b] = [light(over(top, under)), light(under)];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(style.fontSize);
    const large =
      size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    contrast.checked++;
    if (ratio < (large ? 3 : 4.5))
      contrast.failures.push({
        element: label(el),
        text: text.trim().slice(0, 50),
        ratio: Math.floor(ratio * 100) / 100,
        required: large ? 3 : 4.5,
      });
  };
  // WCAG exempts inactive controls and their labels.
  const disabled = (el) =>
    el.closest(":disabled,[aria-disabled=true]") ||
    el.closest("label")?.control?.disabled;

  for (const el of document.querySelectorAll("body, body *")) {
    if (/^(script|style|noscript|option|title)$/i.test(el.tagName)) continue;
    if (!shown(el) || clipped(el) || disabled(el)) continue;
    const style = getComputedStyle(el);
    for (const pseudo of ["::before", "::after"]) {
      const own = getComputedStyle(el, pseudo);
      const text = /^"(.*)"$/.exec(own.content)?.[1] ?? "";
      if (!/[\p{L}\p{N}]/u.test(text)) continue;
      el.scrollIntoView({ block: "center", behavior: "instant" });
      // Its box is unknown: trust the element's background only in the flow.
      if (
        ["static", "relative"].includes(own.position) &&
        own.backgroundImage === "none" &&
        rgba(own.backgroundColor)[3] === 0
      )
        check(el, el.getBoundingClientRect(), own.color, text, own);
      else contrast.unmeasured.push(label(el) + ": texto em " + pseudo);
    }
    const field = /^(input|textarea|select)$/i.test(el.tagName);
    if (field) {
      if (/^(checkbox|radio|range|color|file)$/.test(el.type)) continue;
      el.scrollIntoView({ block: "center", behavior: "instant" });
      const text = el.value || el.placeholder || "";
      if (text)
        check(
          el,
          el.getBoundingClientRect(),
          el.value ? style.color : getComputedStyle(el, "::placeholder").color,
          text,
        );
      continue;
    }
    const nodes = [...el.childNodes].filter(
      (n) => n.nodeType === 3 && n.textContent.trim(),
    );
    if (!nodes.length) continue;
    el.scrollIntoView({ block: "center", behavior: "instant" });
    for (const node of nodes) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = [...range.getClientRects()].find((r) => r.width > 1);
      if (rect)
        check(
          el,
          rect,
          el instanceof SVGElement ? style.fill : style.color,
          node.textContent,
        );
    }
  }
  scrollTo(0, 0);

  const targets = { checked: 0, failures: [], exceptions: [] };
  let controls = 0;
  for (const el of document.querySelectorAll(focusable)) {
    if (disabled(el)) continue;
    const labels = [...(el.labels ?? [])].filter(shown);
    const choice = /^(checkbox|radio)$/.test(el.type ?? "");
    const boxes = [el, ...(choice ? labels : [])]
      .filter((e) => e.checkVisibility() && !clipped(e))
      .map((e) => e.getBoundingClientRect());
    if (!boxes.length) continue;
    el.dataset.measure = String(controls++);
    targets.checked++;
    // One decimal: the browser places boxes in fractions of a pixel.
    const side = (end, start) =>
      Math.round(
        10 *
          (Math.max(...boxes.map((r) => r[end])) -
            Math.min(...boxes.map((r) => r[start]))),
      ) / 10;
    const width = side("right", "left");
    const height = side("bottom", "top");
    if (width >= 24 && height >= 24) continue;
    const item = { element: label(el), size: `${width}x${height}` };
    // WCAG 2.5.8 exempts links inside a sentence.
    const sentence =
      el.matches("a") &&
      getComputedStyle(el).display === "inline" &&
      [...el.parentElement.childNodes].some(
        (n) => n.nodeType === 3 && /\p{L}/u.test(n.textContent),
      );
    targets[sentence ? "exceptions" : "failures"].push(item);
  }

  return {
    contrast,
    targets,
    controls,
    overflow:
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth + 1,
  };
}

/** Changed pixels whose contrast between the two images is at least 3:1. */
async function changed([before, after]) {
  const pixels = async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes]));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height).data;
  };
  const light = (d, i) => {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [a, b] = [await pixels(before), await pixels(after)];
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2])
      continue;
    const [x, y] = [light(a, i), light(b, i)];
    if ((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) >= 3) count++;
  }
  return count;
}

/**
 * Walks the page with Tab and compares each control with and without focus.
 * Focus counts as visible when the pixels that change, at 3:1 or more, would
 * draw a 1 px line along the control's longer side.
 */
async function focus(page, helper, controls) {
  const result = { checked: 0, failures: [], unreached: [] };
  const seen = new Set();
  await page.evaluate(() => {
    document.activeElement?.blur();
    getSelection()?.removeAllRanges();
  });
  for (let i = 0; i < controls + 3 && seen.size < controls; i++) {
    await page.keyboard.press("Tab");
    const now = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const boxes = [el, ...(el.labels ?? [])]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 1 && r.height > 1);
      if (!boxes.length) return null;
      const left = Math.min(...boxes.map((r) => r.left)) - 8;
      const top = Math.min(...boxes.map((r) => r.top)) - 8;
      const right = Math.max(...boxes.map((r) => r.right)) + 8;
      const bottom = Math.max(...boxes.map((r) => r.bottom)) + 8;
      const own = boxes[0];
      const clip = {
        x: Math.max(0, left),
        y: Math.max(0, top),
        width: Math.min(innerWidth, right) - Math.max(0, left),
        height: Math.min(innerHeight, bottom) - Math.max(0, top),
      };
      return {
        id: el.dataset.measure,
        name:
          el.tagName.toLowerCase() +
          " " +
          JSON.stringify(
            (
              el.getAttribute("aria-label") ||
              el.labels?.[0]?.textContent ||
              el.textContent ||
              ""
            )
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 50),
          ),
        side: Math.max(own.width, own.height),
        clip,
      };
    });
    if (!now?.id || seen.has(now.id)) continue;
    seen.add(now.id);
    result.checked++;
    if (now.clip.width < 1 || now.clip.height < 1) {
      result.failures.push(now.name + ": fora da área visível");
      continue;
    }
    const shot = async () =>
      (
        await page.screenshot({ clip: now.clip, animations: "disabled" })
      ).toString("base64");
    const focused = await shot();
    await page.evaluate(() => document.activeElement.blur());
    const pixels = await helper.evaluate(changed, [await shot(), focused]);
    if (pixels < now.side) result.failures.push(now.name);
  }
  result.unreached = await page.evaluate(
    (ids) =>
      [...document.querySelectorAll("[data-measure]")]
        .filter((el) => !ids.includes(el.dataset.measure))
        // Arrow keys reach the other options of a group.
        .filter((el) => el.type !== "radio" && el.tabIndex >= 0)
        .map((el) => el.outerHTML.slice(0, 80)),
    [...seen],
  );
  return result;
}

/** `helper` is a blank page of the same browser, used to compare images. */
export async function measure(page, helper) {
  const { controls, ...result } = await page.evaluate(inspect, FOCUSABLE);
  return { ...result, focus: await focus(page, helper, controls) };
}

export const failures = (m) =>
  m.contrast.failures.length +
  m.targets.failures.length +
  m.focus.failures.length +
  m.focus.unreached.length +
  (m.overflow ? 1 : 0);

/** Runs in the browser. */
function inspectWeb({ isPublic, focusable }) {
  const label = (el) =>
    el.tagName.toLowerCase() +
    (el.id ? "#" + el.id : "") +
    (el.textContent.trim()
      ? " " +
        JSON.stringify(el.textContent.replace(/\s+/g, " ").trim().slice(0, 50))
      : "");
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    return el.checkVisibility() && r.width > 1 && r.height > 1;
  };
  const all = (selector) =>
    [...document.querySelectorAll(selector)].filter(shown);

  /** Characters in each rendered line. */
  const linesOf = (el) => {
    const lines = [];
    let bottom = -Infinity;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      for (let i = 0; i < node.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rect = range.getClientRects()[0];
        if (!rect || rect.width === 0) continue;
        // Superscripts and inline code share the line: compare the middle.
        if ((rect.top + rect.bottom) / 2 > bottom) {
          lines.push(0);
          bottom = rect.bottom;
        }
        lines[lines.length - 1]++;
      }
    return lines;
  };
  const blocks = "p,li,dd,blockquote,figcaption";
  const lines = { checked: 0, short: 0, failures: [] };
  for (const el of all(blocks)) {
    if (el.querySelector(blocks) || el.closest("nav")) continue;
    const counts = linesOf(el);
    if (!counts.length) continue;
    lines.checked++;
    const longest = Math.max(...counts);
    const total = counts.reduce((sum, n) => sum + n, 0);
    const fail = (rule, value) =>
      lines.failures.push({ element: label(el), rule, value });
    if (longest > 75) fail("até 75", longest);
    // Below this the text is a caption or a card, read at a glance.
    if (total < 120) {
      lines.short++;
      continue;
    }
    // The last line ends where the text ends.
    const full = counts.slice(0, -1).sort((a, b) => a - b);
    const typical = full[Math.floor(full.length / 2)] ?? longest;
    const size = parseFloat(getComputedStyle(el).fontSize);
    // 45 characters of 16 px do not fit in a phone.
    if (innerWidth >= 768) {
      if (typical < 45) fail("ao menos 45", typical);
    } else if (size < 16) fail("fonte de 16 px ou mais", size);
  }

  const page = [];
  const meta = (name) =>
    document.querySelector(`meta[name="${name}"]`)?.content.trim() ?? "";
  if (!document.title.trim()) page.push("sem título");
  if (!document.documentElement.lang) page.push("sem idioma");
  if (isPublic && !meta("description")) page.push("sem descrição");
  if (!isPublic && !/noindex/i.test(meta("robots")))
    page.push("página interna sem noindex");
  if (isPublic && /noindex/i.test(meta("robots")))
    page.push("página pública com noindex");
  const headings = all("h1,h2,h3,h4,h5,h6");
  const first = headings.filter((h) => h.tagName === "H1").length;
  if (first !== 1) page.push(`${first} h1 visíveis`);
  let level = 0;
  for (const h of headings) {
    const now = Number(h.tagName[1]);
    if (now > level + 1)
      page.push(`título h${now} depois de ${level ? "h" + level : "nenhum"}`);
    level = now;
  }
  const mains = all("main").length;
  if (mains !== 1) page.push(`main: ${mains}`);
  if (isPublic)
    for (const tag of ["header", "nav", "footer"])
      // A menu may be closed on a narrow screen.
      if (!document.querySelector(tag)) page.push("sem " + tag);
  for (const img of document.images) {
    if (!img.hasAttribute("alt")) page.push(`${label(img)} sem alt`);
    if (!img.hasAttribute("width") || !img.hasAttribute("height"))
      page.push(`${label(img)} sem width e height`);
  }

  // A pointer cursor announces a click: the keyboard must reach it too.
  const pointer = (el) => el && getComputedStyle(el).cursor === "pointer";
  const mouseOnly = all("body *")
    .filter((el) => pointer(el) && !pointer(el.parentElement))
    .filter((el) => !el.closest(focusable + ",label,:disabled"))
    .map(label);

  return { lines, page, mouseOnly };
}

/**
 * Web rules that do not depend on focus: line length, basic SEO and controls
 * that only work with a mouse. `isPublic` is false for pages behind a login.
 */
export const measureWeb = (page, { isPublic }) =>
  page.evaluate(inspectWeb, { isPublic, focusable: FOCUSABLE });

export const webFailures = (m) =>
  m.lines.failures.length + m.page.length + m.mouseOnly.length;
