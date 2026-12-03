// Importação de arquivo como texto (recurso do Vite/Vitest), usada no teste de contrato.
declare module '*.sql?raw' {
  const conteudo: string;
  export default conteudo;
}

declare module '*.rs?raw' {
  const conteudo: string;
  export default conteudo;
}
