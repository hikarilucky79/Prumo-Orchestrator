#!/usr/bin/env node
// Serves the example and keeps accounts in memory. It exists to exercise the
// entry flow; it is not a base for a real sign-in service.
// Usage: node benchmarks/design/entrada/server.mjs [PORT]
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { join, resolve } from "node:path";
import { completo, limpar } from "./plano.mjs";

const TIPOS = {
  "index.html": "text/html; charset=utf-8",
  "app.mjs": "text/javascript; charset=utf-8",
  "plano.mjs": "text/javascript; charset=utf-8",
  "style.css": "text/css; charset=utf-8",
  "plantas.svg": "image/svg+xml",
  "figtree.woff2": "font/woff2",
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normal = (email) =>
  String(email ?? "")
    .trim()
    .toLowerCase();
const plano = (r) => (completo(limpar(r)) ? limpar(r) : null);

function guardar(senha) {
  const sal = randomBytes(16);
  return { sal, hash: scryptSync(senha, sal, 32) };
}
const confere = (senha, { sal, hash }) =>
  timingSafeEqual(scryptSync(String(senha ?? ""), sal, 32), hash);

/** `enviados` holds the recovery messages a real service would e-mail. */
export function criarServidor() {
  const contas = new Map();
  const sessoes = new Map();
  const links = new Map();
  const enviados = [];

  const rotas = {
    "GET /api/eu": (_, { conta }) => [200, { conta: conta ?? null }],
    "POST /api/conta": (corpo, { entrar }) => {
      const email = normal(corpo.email);
      if (!EMAIL.test(email) || String(corpo.senha ?? "").length < 8)
        return [400, { erro: "dados" }];
      if (corpo.aceite !== true) return [400, { erro: "aceite" }];
      if (contas.has(email)) return [409, { erro: "email_usado" }];
      contas.set(email, {
        senha: guardar(corpo.senha),
        aceite: new Date().toISOString(),
        respostas: plano(corpo.respostas),
      });
      return [201, { conta: entrar(email) }];
    },
    "POST /api/entrar": (corpo, { entrar }) => {
      const email = normal(corpo.email);
      const conta = contas.get(email);
      if (!conta || !confere(corpo.senha, conta.senha))
        return [401, { erro: "senha" }];
      return [200, { conta: entrar(email) }];
    },
    "POST /api/sair": (_, { sair }) => {
      sair();
      return [200, {}];
    },
    "PUT /api/plano": (corpo, { conta }) => {
      const respostas = plano(corpo.respostas);
      if (!conta) return [401, { erro: "sessao" }];
      if (!respostas) return [400, { erro: "dados" }];
      contas.get(conta.email).respostas = respostas;
      return [200, { conta: { ...conta, respostas } }];
    },
    // The answer is the same whether or not the account exists.
    "POST /api/senha": (corpo, { origem }) => {
      const email = normal(corpo.email);
      if (contas.has(email)) {
        const chave = randomBytes(24).toString("base64url");
        links.set(chave, { email, ate: Date.now() + 30 * 60_000 });
        enviados.push({ email, link: `${origem}/?redefinir=${chave}` });
      }
      return [202, {}];
    },
    "POST /api/redefinir": (corpo, { entrar }) => {
      const link = links.get(corpo.chave);
      if (!link || link.ate < Date.now()) return [410, { erro: "link" }];
      if (String(corpo.senha ?? "").length < 8) return [400, { erro: "dados" }];
      contas.get(link.email).senha = guardar(corpo.senha);
      // A new password ends every older link and session of the account.
      for (const [chave, outro] of links)
        if (outro.email === link.email) links.delete(chave);
      for (const [id, email] of sessoes)
        if (email === link.email) sessoes.delete(id);
      return [200, { conta: entrar(link.email) }];
    },
  };

  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://local");
    const json = (status, corpo) => {
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify(corpo));
    };
    try {
      const rota = rotas[`${req.method} ${pathname}`];
      if (rota) {
        let texto = "";
        for await (const parte of req) {
          texto += parte;
          if (texto.length > 10_000) return json(413, { erro: "tamanho" });
        }
        let corpo = {};
        try {
          corpo = JSON.parse(texto || "{}") ?? {};
        } catch {
          return json(400, { erro: "dados" });
        }
        const sessao = /(?:^|; )sessao=([\w-]+)/.exec(req.headers.cookie)?.[1];
        const ver = (email) =>
          contas.has(email)
            ? { email, respostas: contas.get(email).respostas }
            : undefined;
        const cookie = (valor, resto = "") =>
          res.setHeader(
            "set-cookie",
            `sessao=${valor}; HttpOnly; SameSite=Strict; Path=/${resto}`,
          );
        const [status, resposta] = rota(corpo, {
          conta: ver(sessoes.get(sessao)),
          // The Host header comes from the client and could be forged.
          origem: `http://127.0.0.1:${server.address().port}`,
          entrar: (email) => {
            const id = randomBytes(24).toString("base64url");
            sessoes.set(id, email);
            cookie(id, "; Max-Age=2592000");
            return ver(email);
          },
          sair: () => {
            sessoes.delete(sessao);
            cookie("", "; Max-Age=0");
          },
        });
        return json(status, resposta);
      }
      const nome = pathname === "/" ? "index.html" : pathname.slice(1);
      if (req.method !== "GET" || !Object.hasOwn(TIPOS, nome))
        return json(404, { erro: "rota" });
      const arquivo = readFileSync(join(import.meta.dirname, nome));
      res.writeHead(200, { "content-type": TIPOS[nome] });
      res.end(arquivo);
    } catch {
      if (!res.headersSent) json(500, { erro: "servidor" });
      else res.end();
    }
  });
  return {
    enviados,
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
  const app = criarServidor();
  const avisar = app.enviados.push.bind(app.enviados);
  app.enviados.push = (m) => {
    console.log(`Link para ${m.email}: ${m.link}`);
    return avisar(m);
  };
  console.log(await app.abrir(Number(process.argv[2] ?? 4321)));
}
