// Importação de arquivo como texto (recurso do Vite/Vitest), usada no teste de contrato.
declare module '*.sql?raw' {
  const conteudo: string;
  export default conteudo;
}

declare module '*.rs?raw' {
  const conteudo: string;
  export default conteudo;
}

// import.meta.glob do Vite (o Vitest usa o mesmo carregador): só a forma usada no teste de contrato.
interface ImportMeta {
  glob<T>(padrao: string, opcoes: { query: '?raw'; import: 'default'; eager: true }): Record<string, T>;
}
