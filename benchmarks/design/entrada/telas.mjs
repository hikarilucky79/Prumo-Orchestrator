// Every screen and state of the example, and the steps that open it. Each one
// starts from a clean browser and a clean server.

export const EMAIL = "ana@exemplo.com";
export const SENHA = "folhas-verdes";
export const HOJE = new Date("2027-01-04T09:00:00");

const botao = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
const marcar = async (page, ...nomes) => {
  for (const nome of nomes) await page.getByLabel(nome).check();
};

export const passos = {
  async comecar(page) {
    await botao(page, "Montar meu plano");
  },
  async plantas(page, ...nomes) {
    await passos.comecar(page);
    await marcar(page, ...(nomes.length ? nomes : ["Samambaia", "Jiboia"]));
    await botao(page, "Continuar");
  },
  async luz(page) {
    await passos.plantas(page);
    await marcar(page, "Claridade");
    await botao(page, "Continuar");
  },
  async plano(page) {
    await passos.luz(page);
    await marcar(page, "Quarta");
    await botao(page, "Continuar");
  },
  async conta(page) {
    await passos.plano(page);
    await botao(page, "Criar conta e guardar");
  },
  async preencher(page, { email = EMAIL, senha = SENHA, aceite } = {}) {
    await page.getByLabel("E-mail").fill(email);
    await page.locator("#senha").fill(senha);
    if (aceite) await page.getByRole("checkbox").check();
  },
  async criar(page) {
    await passos.conta(page);
    await passos.preencher(page, { aceite: true });
    await botao(page, "Criar conta");
    await page.getByText(EMAIL).waitFor();
  },
  async entrar(page) {
    await botao(page, "Já tenho conta");
  },
  async esqueci(page) {
    await passos.entrar(page);
    await botao(page, "Esqueci a senha");
  },
  async link(page) {
    await passos.esqueci(page);
    await page.getByLabel("E-mail").fill(EMAIL);
    await botao(page, "Enviar link");
    await page.getByText("Confira o seu e-mail").waitFor();
  },
};

/** Creates an account straight on the server. */
export const contaExistente = (page, respostas = null) =>
  page.context().request.post("/api/conta", {
    data: { email: EMAIL, senha: SENHA, aceite: true, respostas },
  });
/** The same, on a device that is signed out. */
export async function contaDeOutroAparelho(page, respostas) {
  await contaExistente(page, respostas);
  await page.context().clearCookies();
}
const PLANO = { plantas: ["orquidea", "suculenta"], luz: "sol", dia: null };
/** Leaves the next call waiting, so that the busy state can be seen. */
const segurar = (page, rota) => page.route("**/api/" + rota, () => {});

// `antes` runs before the app opens; `abrir` runs in the open app.
export const TELAS = [
  {
    nome: "01-abrindo",
    antes: (page) => segurar(page, "eu"),
    abrir: (page) => page.getByText("Abrindo…").waitFor(),
  },
  { nome: "02-entrada", abrir: async () => {} },
  { nome: "03-plantas", abrir: passos.comecar },
  {
    nome: "04-plantas-sem-escolha",
    async abrir(page) {
      await passos.comecar(page);
      await botao(page, "Continuar");
    },
  },
  {
    nome: "05-luz",
    async abrir(page) {
      await passos.plantas(page);
      await marcar(page, "Claridade");
    },
  },
  { nome: "06-dia-opcional", abrir: passos.luz },
  { nome: "07-plano", abrir: passos.plano },
  {
    nome: "08-sem-conta",
    async abrir(page) {
      await passos.plano(page);
      await botao(page, "Continuar sem conta");
    },
  },
  { nome: "09-criar-conta", abrir: passos.conta },
  {
    nome: "10-campos-com-erro",
    async abrir(page) {
      await passos.conta(page);
      await passos.preencher(page, { email: "ana", senha: "123" });
      await botao(page, "Criar conta");
    },
  },
  {
    nome: "11-politica",
    async abrir(page) {
      await passos.conta(page);
      await botao(page, "Ler a política");
    },
  },
  {
    nome: "12-criando-conta",
    async abrir(page) {
      await passos.conta(page);
      await segurar(page, "conta");
      await passos.preencher(page, { aceite: true });
      await botao(page, "Criar conta");
      await page.getByText("Criando conta…").waitFor();
    },
  },
  {
    nome: "13-email-ja-usado",
    antes: (page) => contaDeOutroAparelho(page),
    async abrir(page) {
      await passos.conta(page);
      await passos.preencher(page, { aceite: true });
      await botao(page, "Criar conta");
      await page.getByText("Este e-mail já tem conta.").waitFor();
    },
  },
  {
    nome: "14-sem-internet",
    async abrir(page) {
      await passos.conta(page);
      await passos.preencher(page, { aceite: true });
      await page.context().setOffline(true);
      await botao(page, "Criar conta");
      await page.getByText("Sem internet.").waitFor();
    },
  },
  {
    nome: "15-internet-voltou",
    async abrir(page) {
      await passos.conta(page);
      await passos.preencher(page, { aceite: true });
      await page.context().setOffline(true);
      await botao(page, "Criar conta");
      await page.getByText("Sem internet.").waitFor();
      await page.context().setOffline(false);
      await page.getByText("A internet voltou.").waitFor();
    },
  },
  {
    nome: "16-app-reaberto",
    async abrir(page) {
      await passos.luz(page);
      await page.reload();
      await page.getByText("Você voltou para onde parou.").waitFor();
    },
  },
  { nome: "17-entrar", abrir: passos.entrar },
  {
    nome: "18-senha-errada",
    antes: (page) => contaDeOutroAparelho(page),
    async abrir(page) {
      await passos.entrar(page);
      await passos.preencher(page, { senha: "errada-123" });
      await botao(page, "Entrar");
      await page.getByText("E-mail ou senha não conferem.").waitFor();
    },
  },
  { nome: "19-esqueci-a-senha", abrir: passos.esqueci },
  { nome: "20-link-enviado", abrir: passos.link },
  {
    nome: "21-senha-nova",
    antes: (page) => contaDeOutroAparelho(page),
    async abrir(page, { enviados }) {
      await passos.link(page);
      await page.goto(enviados[0].link);
      await page.getByText("Crie uma senha nova").waitFor();
    },
  },
  {
    nome: "22-link-vencido",
    async abrir(page) {
      await page.goto("/?redefinir=vencido");
      await page.locator("#senha").fill(SENHA);
      await botao(page, "Salvar e entrar");
      await page.getByText("Este link não vale mais").waitFor();
    },
  },
  { nome: "23-inicio", abrir: passos.criar },
  {
    nome: "24-conta-sem-plano",
    antes: (page) => contaExistente(page),
    abrir: (page) => page.getByText("Você ainda não tem um plano").waitFor(),
  },
  {
    nome: "25-dois-planos",
    antes: (page) => contaDeOutroAparelho(page, PLANO),
    async abrir(page) {
      await passos.conta(page);
      await botao(page, "Já tenho conta");
      await passos.preencher(page);
      await botao(page, "Entrar");
      await page.getByText("Neste aparelho há outro").waitFor();
    },
  },
  {
    nome: "26-sessao-terminou",
    async abrir(page) {
      await passos.criar(page);
      await page.context().clearCookies();
      await page.getByRole("button", { name: "Mudar luz" }).click();
      await page.getByRole("radio", { name: /^Sol direto/ }).check();
      await botao(page, "Continuar");
      await page.getByText("Sua sessão terminou.").waitFor();
    },
  },
  {
    nome: "27-servidor-fora",
    antes: (page) =>
      page.route("**/api/eu", (rota) => rota.fulfill({ status: 500 })),
    abrir: (page) =>
      page.getByText("Não deu para falar com o servidor.").waitFor(),
  },
];
