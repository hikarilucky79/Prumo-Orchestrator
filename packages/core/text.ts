/** Matching of Portuguese and English words in goals, paths and identifiers. */

const suffixes = [
  "mentos mento acoes acao icoes icao ations ation itions ition",
  "ments ment adores adora ador ando endo indo ados adas idos idas ado ada ido",
  "ida ating ated ates ate ings ing ivos ivas ivo iva ers er ors or ar ir ed es",
  "os as s a e o",
]
  .join(" ")
  .split(" ");
const stopWords = new Set(
  "de da do das dos para com sem por pelo pela em no na nos nas um uma uns umas os as ao aos que ou se the an of to for in on at with and or is are be by from into this that seu sua novo nova novos novas new quando cada mais muito esta este essa esse nao not it"
    .split(" ")
    .concat("a", "e", "o"),
);
// Each line is one concept. Words are compared after stemming.
const synonyms = `
user usuario|customer cliente|payment pagamento pagar|order pedido|product produto
cart carrinho|button botao|card cartao|form formulario|field campo|table tabela
list lista listar|modal dialog dialogo|validate validar validacao|save salvar gravar persistir persist
load carregar|search buscar busca pesquisar pesquisa find procurar|filter filtrar filtro
sort ordenar ordenacao|create criar criacao add adicionar|remove remover delete excluir apagar
update atualizar|price preco|sum soma somar|round arredondar arredondamento|currency moeda reais brl
login signin autenticar autenticacao auth authentication|logout signout|password senha
error erro|message mensagem|test teste testar|page pagina|image imagem|file arquivo
path caminho|report relatorio|send enviar envio|download baixar|header cabecalho
footer rodape|color cor|size tamanho|address endereco|phone telefone|invoice fatura
stock estoque|discount desconto|notification notificacao notificar|percent porcentagem percentual
component componente|dependency dependencia|package pacote|library biblioteca
documentation documentacao documentar docs|review revisao revisar|security seguranca
performance desempenho|accessibility acessibilidade a11y acessivel|responsive responsivo
refactor refatorar refatoracao|database banco|query consulta|index indice|server servidor
route rota|deploy implantar|requirement requisito|architecture arquitetura
bug defeito|fix corrigir correcao conserto consertar|slow lento lentidao|contrast contraste
memory memoria|shape formato format formatar|animation animacao animar|icon icone
coupon cupom|category categoria|comment comentario|history historico|shipping frete
schedule agenda agendar agendamento|settings configuracao configuracoes config
translate traduzir traducao translation|chart grafico|state estado|schema esquema
`;

export const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "");

export function stem(word: string) {
  for (const suffix of suffixes) {
    if (word.length - suffix.length >= 4 && word.endsWith(suffix)) {
      const root = word.slice(0, -suffix.length);
      return /([^aeiou])\1$/.test(root) ? root.slice(0, -1) : root;
    }
  }
  return word;
}
const concepts = new Map<string, string>();
for (const group of synonyms.trim().split(/[|\n]/)) {
  const words = group.trim().split(" ");
  for (const word of words) concepts.set(stem(word), words[0]!);
}

/** Splits prose, paths and camelCase names into comparable concepts. */
export function terms(text: string) {
  const words = plain(text)
    .replace(/([a-z\d])([A-Z])|([A-Z])([A-Z][a-z])/g, "$1$3 $2$4")
    .toLowerCase()
    .split(/[^a-z\d]+/);
  const found = new Set<string>();
  for (const word of words) {
    if (word.length < 2 || stopWords.has(word)) continue;
    const root = stem(word);
    found.add(concepts.get(root) ?? root);
  }
  return found;
}

/** True when every word of the phrase is present. */
export function mentions(words: Set<string>, phrase: string) {
  const wanted = terms(phrase);
  return wanted.size > 0 && [...wanted].every((word) => words.has(word));
}
