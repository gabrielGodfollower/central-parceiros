//! Cofre do Windows (Gerenciador de Credenciais) para a sessão do login.
//!
//! O Windows aceita no máximo 2.560 bytes por credencial e a sessão do Supabase pode passar disso,
//! então o valor é guardado em pedaços: `<chave>#n` (quantos pedaços) e `<chave>#0`, `<chave>#1`...
//! A lógica de pedaços fica separada do armazenamento para ser testada sem o Windows.

use std::collections::HashMap;

/// Nome do "serviço" no Gerenciador de Credenciais (aparece como `com.centralparceiros.app/...`).
pub const SERVICO: &str = "com.centralparceiros.app";
/// Bem abaixo do limite de 2.560 bytes do Windows (texto em UTF-16 dobra o tamanho de cada caractere ASCII).
pub const TAMANHO_PEDACO: usize = 1000;
const MAX_PEDACOS: usize = 64;

pub trait Armazem {
    fn ler(&self, nome: &str) -> Result<Option<String>, String>;
    fn gravar(&mut self, nome: &str, valor: &str) -> Result<(), String>;
    fn apagar(&mut self, nome: &str) -> Result<(), String>;
}

/// Só deixa a tela usar chaves com cara de chave (ex.: `sb-abc-auth-token`), nada de caminho ou espaço.
pub fn chave_valida(chave: &str) -> bool {
    !chave.is_empty()
        && chave.len() <= 100
        && chave.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

/// Chaves que a tela pode ler e gravar direto (`cofre_*`): só as da sessão do Supabase (`sb-...`).
/// A senha da API de loja fica em outra chave (`loja-...`) e nunca volta para a tela.
pub fn chave_de_sessao(chave: &str) -> bool {
    chave_valida(chave) && chave.starts_with("sb-")
}

fn nome_contagem(chave: &str) -> String {
    format!("{chave}#n")
}
fn nome_pedaco(chave: &str, i: usize) -> String {
    format!("{chave}#{i}")
}

pub fn ler(a: &impl Armazem, chave: &str) -> Result<Option<String>, String> {
    if !chave_valida(chave) {
        return Err("chave inválida".into());
    }
    let Some(n) = a.ler(&nome_contagem(chave))? else { return Ok(None) };
    let n: usize = n.parse().map_err(|_| "contagem inválida no cofre".to_string())?;
    if n > MAX_PEDACOS {
        return Err("valor grande demais no cofre".into());
    }
    let mut valor = String::new();
    for i in 0..n {
        match a.ler(&nome_pedaco(chave, i))? {
            Some(p) => valor.push_str(&p),
            None => return Ok(None), // gravação incompleta: trata como sem sessão
        }
    }
    Ok(Some(valor))
}

pub fn gravar(a: &mut impl Armazem, chave: &str, valor: &str) -> Result<(), String> {
    if !chave_valida(chave) {
        return Err("chave inválida".into());
    }
    let pedacos: Vec<String> = valor
        .chars()
        .collect::<Vec<_>>()
        .chunks(TAMANHO_PEDACO)
        .map(|c| c.iter().collect())
        .collect();
    if pedacos.len() > MAX_PEDACOS {
        return Err("valor grande demais para o cofre".into());
    }
    let antigo = a.ler(&nome_contagem(chave))?.and_then(|n| n.parse::<usize>().ok()).unwrap_or(0);
    for (i, p) in pedacos.iter().enumerate() {
        a.gravar(&nome_pedaco(chave, i), p)?;
    }
    a.gravar(&nome_contagem(chave), &pedacos.len().to_string())?;
    for i in pedacos.len()..antigo.min(MAX_PEDACOS) {
        a.apagar(&nome_pedaco(chave, i))?;
    }
    Ok(())
}

pub fn apagar(a: &mut impl Armazem, chave: &str) -> Result<(), String> {
    if !chave_valida(chave) {
        return Err("chave inválida".into());
    }
    let n = a.ler(&nome_contagem(chave))?.and_then(|n| n.parse::<usize>().ok()).unwrap_or(0);
    a.apagar(&nome_contagem(chave))?;
    for i in 0..n.min(MAX_PEDACOS) {
        a.apagar(&nome_pedaco(chave, i))?;
    }
    Ok(())
}

/// O cofre de verdade (Windows Credential Manager via crate `keyring`).
pub struct CofreDoSistema;

impl Armazem for CofreDoSistema {
    fn ler(&self, nome: &str) -> Result<Option<String>, String> {
        let e = keyring::Entry::new(SERVICO, nome).map_err(|e| e.to_string())?;
        match e.get_password() {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }
    fn gravar(&mut self, nome: &str, valor: &str) -> Result<(), String> {
        let e = keyring::Entry::new(SERVICO, nome).map_err(|e| e.to_string())?;
        e.set_password(valor).map_err(|e| e.to_string())
    }
    fn apagar(&mut self, nome: &str) -> Result<(), String> {
        let e = keyring::Entry::new(SERVICO, nome).map_err(|e| e.to_string())?;
        match e.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// Cofre em memória, para os testes.
#[derive(Default)]
pub struct CofreNaMemoria(pub HashMap<String, String>);

impl Armazem for CofreNaMemoria {
    fn ler(&self, nome: &str) -> Result<Option<String>, String> {
        Ok(self.0.get(nome).cloned())
    }
    fn gravar(&mut self, nome: &str, valor: &str) -> Result<(), String> {
        if valor.encode_utf16().count() * 2 > 2560 {
            return Err("acima do limite do Windows".into());
        }
        self.0.insert(nome.into(), valor.into());
        Ok(())
    }
    fn apagar(&mut self, nome: &str) -> Result<(), String> {
        self.0.remove(nome);
        Ok(())
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn guarda_e_le_sessao_grande_em_pedacos() {
        let mut c = CofreNaMemoria::default();
        let sessao = "x".repeat(4321) + "ção";
        gravar(&mut c, "sb-proj-auth-token", &sessao).unwrap();
        assert_eq!(ler(&c, "sb-proj-auth-token").unwrap().as_deref(), Some(sessao.as_str()));
        assert_eq!(c.0.get("sb-proj-auth-token#n").map(String::as_str), Some("5"));
    }

    #[test]
    fn regravar_menor_apaga_os_pedacos_que_sobraram() {
        let mut c = CofreNaMemoria::default();
        gravar(&mut c, "k", &"a".repeat(3500)).unwrap();
        gravar(&mut c, "k", "curto").unwrap();
        assert_eq!(ler(&c, "k").unwrap().as_deref(), Some("curto"));
        assert!(!c.0.contains_key("k#1"));
        assert!(!c.0.contains_key("k#3"));
    }

    #[test]
    fn apagar_some_com_tudo() {
        let mut c = CofreNaMemoria::default();
        gravar(&mut c, "k", &"a".repeat(2500)).unwrap();
        apagar(&mut c, "k").unwrap();
        assert!(c.0.is_empty());
        assert_eq!(ler(&c, "k").unwrap(), None);
    }

    #[test]
    fn valor_vazio_e_sem_registro() {
        let mut c = CofreNaMemoria::default();
        assert_eq!(ler(&c, "k").unwrap(), None);
        gravar(&mut c, "k", "").unwrap();
        assert_eq!(ler(&c, "k").unwrap().as_deref(), Some(""));
    }

    #[test]
    fn recusa_chave_estranha() {
        let mut c = CofreNaMemoria::default();
        for chave in ["", "a b", "../x", "a/b", &"a".repeat(101)] {
            assert!(gravar(&mut c, chave, "v").is_err(), "aceitou {chave:?}");
            assert!(ler(&c, chave).is_err());
        }
        assert!(chave_valida("sb-upngmibhjpbkgdaquamr-auth-token"));
    }

    #[test]
    fn tela_so_mexe_na_sessao() {
        assert!(chave_de_sessao("sb-upngmibhjpbkgdaquamr-auth-token"));
        assert!(chave_de_sessao("sb-upngmibhjpbkgdaquamr-auth-token-code-verifier"));
        assert!(!chave_de_sessao("loja-shopee-0b7f3c2e-1a2b-4c3d-8e9f-001122334455"));
        assert!(!chave_de_sessao("sb x"));
    }

    #[test]
    fn gravacao_incompleta_vira_sem_sessao() {
        let mut c = CofreNaMemoria::default();
        gravar(&mut c, "k", &"a".repeat(2500)).unwrap();
        c.0.remove("k#1");
        assert_eq!(ler(&c, "k").unwrap(), None);
    }
}
