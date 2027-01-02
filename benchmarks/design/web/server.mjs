#!/usr/bin/env node
// Serves the two examples and keeps the sample data in memory.
// Usage: node benchmarks/design/web/server.mjs [PORT]
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const TIPOS = {
  html: "text/html; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  woff2: "font/woff2",
};
const ARQUIVOS = new Set([
  "landing/index.html",
  "landing/app.mjs",
  "landing/style.css",
  "painel/index.html",
  "painel/app.mjs",
  "painel/style.css",
  "comum/base.css",
  "comum/archivo.woff2",
]);

const ETAPAS = ["Recebida", "Conserto", "Esperando peça", "Pronta"];
const DEFEITOS = [
  "pneu",
  "freio",
  "roda",
  "marcha",
  "corrente",
  "revisao",
  "nao-sei",
];
const DIA = /^\d{4}-\d{2}-\d{2}$/;
export const AGORA = "2027-01-05T09:12";

const agenda = () =>
  Object.entries({
    "2027-01-05": ["9h-", "11h", "14h"],
    "2027-01-06": ["9h", "11h-", "16h"],
    "2027-01-07": ["10h", "14h", "16h"],
    "2027-01-08": ["9h-", "11h-", "15h"],
    "2027-01-09": ["9h", "10h", "12h-"],
  }).map(([dia, horas]) => ({
    dia,
    horas: horas.map((h) => ({
      hora: h.replace("-", ""),
      livre: !h.endsWith("-"),
    })),
  }));

const ordens = () =>
  [
    "412|Aro 29 preta|Marina Prado|Freio fraco|Conserto|2027-01-04||45",
    "409|Dobrável azul|Davi Rocha|Roda torta|Pronta|2027-01-04||50",
    "415|Urbana verde|Lia Campos|Marcha pulando|Esperando peça|2027-01-04||95",
    "418|Speed vermelha|Otávio Reis|Revisão completa|Conserto|2027-01-05|16h|180",
    "420|Infantil aro 16|Nara Lopes|Pneu furado|Recebida|2027-01-05|18h|35",
    "421|Cargueira branca|Téo Martins|Corrente gasta|Recebida|2027-01-06||130",
    "422|Aro 26 cinza|Ivo Sales|Freio fraco|Conserto|2027-01-06||45",
    "417|Gravel bege|Bia Nunes|Revisão completa|Esperando peça|2027-01-07||240",
  ].map((linha) => {
    const [id, bicicleta, cliente, defeito, etapa, prazo, hora, valor] =
      linha.split("|");
    return {
      id: Number(id),
      bicicleta,
      cliente,
      telefone: `(11) 5550-0${id}`,
      defeito,
      etapa,
      prazo,
      hora,
      valor: Number(valor),
      avisado: false,
    };
  });

export function criarServidor() {
  const dias = agenda();
  const lista = ordens();

  const rotas = {
    "GET /api/horarios": () => [200, dias],
    "POST /api/agendamentos": (c) => {
      const numeros = String(c.telefone ?? "").replace(/\D/g, "");
      if (
        !DEFEITOS.includes(c.defeito) ||
        !String(c.nome ?? "").trim() ||
        numeros.length < 10 ||
        numeros.length > 11
      )
        return [400, { erro: "dados" }];
      const vaga = dias
        .find((d) => d.dia === c.dia)
        ?.horas.find((h) => h.hora === c.hora);
      if (!vaga) return [400, { erro: "dados" }];
      if (!vaga.livre) return [409, { erro: "ocupado" }];
      vaga.livre = false;
      return [201, { dia: c.dia, hora: c.hora }];
    },
    "GET /api/ordens": () => [200, { atualizado: AGORA, ordens: lista }],
    "PATCH /api/ordens": (c) => {
      const ordem = lista.find((o) => o.id === c.id);
      if (!ordem) return [404, { erro: "ordem" }];
      if (
        (c.etapa !== undefined && !ETAPAS.includes(c.etapa)) ||
        (c.prazo !== undefined && !DIA.test(c.prazo)) ||
        (c.avisado !== undefined && typeof c.avisado !== "boolean")
      )
        return [400, { erro: "dados" }];
      if (c.etapa !== undefined) ordem.etapa = c.etapa;
      if (c.avisado !== undefined) ordem.avisado = c.avisado;
      if (c.prazo !== undefined) {
        ordem.prazo = c.prazo;
        ordem.hora = typeof c.hora === "string" ? c.hora.slice(0, 5) : "";
      }
      return [200, ordem];
    },
  };

  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://local");
    // Compressed like a real host, so the laboratory numbers are comparable.
    const enviar = (status, tipo, corpo, cache) => {
      const pequeno = /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
      const gzip = pequeno && tipo !== TIPOS.woff2;
      res.writeHead(status, {
        "content-type": tipo,
        "cache-control": cache,
        ...(gzip ? { "content-encoding": "gzip" } : {}),
      });
      res.end(gzip ? gzipSync(corpo) : corpo);
    };
    const json = (status, corpo) =>
      enviar(
        status,
        "application/json; charset=utf-8",
        JSON.stringify(corpo),
        "no-store",
      );
    try {
      const rota = rotas[`${req.method} ${pathname}`];
      if (rota) {
        let texto = "";
        for await (const parte of req) {
          texto += parte;
          if (texto.length > 10_000) return json(413, { erro: "tamanho" });
        }
        let corpo;
        try {
          corpo = JSON.parse(texto || "{}") ?? {};
        } catch {
          return json(400, { erro: "dados" });
        }
        return json(...rota(corpo));
      }
      // Each page lives in its folder, so relative links need the slash.
      if (/^\/(landing|painel)$/.test(pathname)) {
        res.writeHead(308, { location: pathname + "/" });
        return res.end();
      }
      const nome = pathname.slice(1).replace(/\/$/, "/index.html");
      if (req.method !== "GET" || !ARQUIVOS.has(nome))
        return json(404, { erro: "rota" });
      enviar(
        200,
        TIPOS[nome.split(".").at(-1)],
        readFileSync(join(import.meta.dirname, nome)),
        nome.endsWith(".woff2") ? "max-age=31536000, immutable" : "no-cache",
      );
    } catch {
      if (!res.headersSent) json(500, { erro: "servidor" });
      else res.end();
    }
  });
  return {
    abrir: (porta = 0) =>
      new Promise((ok, falha) => {
        server.once("error", falha);
        server.listen(porta, "127.0.0.1", () =>
          ok(`http://127.0.0.1:${server.address().port}`),
        );
      }),
    fechar: () =>
      new Promise((ok) => {
        server.close(ok);
        server.closeAllConnections();
      }),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const url = await criarServidor().abrir(Number(process.argv[2] ?? 4322));
  console.log(`${url}/landing/\n${url}/painel/`);
}
