// Turns the answers into watering dates. Every question is used here; a
// question that would not change the result is not asked.

export const PLANTAS = [
  { id: "samambaia", artigo: "a", nome: "Samambaia", dias: 3 },
  { id: "manjericao", artigo: "o", nome: "Manjericão", dias: 2 },
  { id: "jiboia", artigo: "a", nome: "Jiboia", dias: 7 },
  { id: "orquidea", artigo: "a", nome: "Orquídea", dias: 7 },
  { id: "suculenta", artigo: "a", nome: "Suculenta", dias: 14 },
  { id: "espada", artigo: "a", nome: "Espada-de-são-jorge", dias: 14 },
  {
    id: "outra",
    artigo: "a",
    nome: "Outra planta",
    dias: 5,
    ajuda: "Começa com rega a cada 5 dias",
  },
];
export const LUZES = [
  {
    id: "sol",
    nome: "Sol direto",
    ajuda: "Bate sol na folha por horas",
    fator: 0.7,
  },
  {
    id: "claridade",
    nome: "Claridade",
    ajuda: "Perto da janela, sem sol direto",
    fator: 1,
  },
  {
    id: "pouca",
    nome: "Pouca luz",
    ajuda: "Longe da janela ou corredor",
    fator: 1.4,
  },
];
export const DIAS = [
  ["Seg", "Segunda", 1],
  ["Ter", "Terça", 2],
  ["Qua", "Quarta", 3],
  ["Qui", "Quinta", 4],
  ["Sex", "Sexta", 5],
  ["Sáb", "Sábado", 6],
  ["Dom", "Domingo", 0],
].map(([curto, nome, id]) => ({ curto, nome, id }));

export const VAZIO = { plantas: [], luz: null, dia: null };

/** Keeps only known values, whatever the storage or the network returned. */
export function limpar(valor) {
  const r = valor && typeof valor === "object" ? valor : {};
  const escolhidas = Array.isArray(r.plantas) ? r.plantas : [];
  return {
    plantas: PLANTAS.map((p) => p.id).filter((id) => escolhidas.includes(id)),
    luz: LUZES.some((l) => l.id === r.luz) ? r.luz : null,
    dia: DIAS.some((d) => d.id === r.dia) ? r.dia : null,
  };
}

export const completo = (r) => r.plantas.length > 0 && r.luz !== null;

export function intervalo(planta, luz) {
  const fator = LUZES.find((l) => l.id === luz)?.fator ?? 1;
  return Math.max(1, Math.round(planta.dias * fator));
}

const escolhidas = (r) => PLANTAS.filter((p) => r.plantas.includes(p.id));

/** The preferred day only moves plants watered about once a week or less. */
export const comDiaFixo = (r) =>
  escolhidas(r).filter((p) => intervalo(p, r.luz ?? "pouca") >= 6);
export const diaImporta = (r) => !r.plantas.length || comDiaFixo(r).length > 0;

const maisDias = (data, n) =>
  new Date(data.getFullYear(), data.getMonth(), data.getDate() + n);

/** Waterings of the next `janela` days, grouped by date. */
export function agenda(r, hoje = new Date(), janela = 28) {
  const porDia = new Map();
  const plantas = escolhidas(r).map((p) => {
    let passo = intervalo(p, r.luz);
    let n = 0;
    if (r.dia !== null && passo >= 6) {
      passo = Math.max(7, Math.round(passo / 7) * 7);
      n = (r.dia - hoje.getDay() + 7) % 7;
    }
    const primeira = n;
    for (; n < janela; n += passo) porDia.set(n, [...(porDia.get(n) ?? []), p]);
    return { nome: p.nome, passo, primeira };
  });
  const regas = [...porDia]
    .sort(([a], [b]) => a - b)
    .map(([n, plantas]) => ({ n, data: maisDias(hoje, n), plantas }));
  return { plantas, regas };
}
