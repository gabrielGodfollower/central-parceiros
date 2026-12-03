# Instalação do ambiente (Windows)

Só precisa disso quem for **desenvolver**. Para só usar o programa, baixe o instalador (README).

1. **Node.js 22 LTS**: https://nodejs.org
2. **pnpm 10**: no PowerShell, `corepack enable` (o Node já traz o corepack; a versão certa vem do `package.json`).
3. **Rust** (estável, MSVC): https://rustup.rs
4. **Microsoft C++ Build Tools**: no instalador do Visual Studio Build Tools, marque **"Desenvolvimento para desktop com C++"**.
5. **WebView2**: já vem no Windows 10 (atualizado) e no Windows 11.

Depois:

```powershell
git clone https://github.com/gabrielGodfollower/central-parceiros
cd central-parceiros
pnpm install
pnpm dev          # abre o programa
pnpm test         # testes TypeScript
```

A primeira abertura compila o Rust e demora alguns minutos. As seguintes são rápidas.
