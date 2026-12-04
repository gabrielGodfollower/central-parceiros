//! "Ler produto": baixa a página do produto (para a tela tirar nome, preço e foto) e a foto do produto.
//! Só endereços https das lojas atendidas e dos servidores de foto delas, seguindo no máximo 5
//! redirecionamentos, sem sair dessas listas. A leitura dos dados é feita na tela (packages/lojas/src/pagina.ts).

use std::time::Duration;
use tauri::Url;

const TEMPO_LIMITE: Duration = Duration::from_secs(15);
const MAX_SALTOS: usize = 5;
const MAX_PAGINA: u64 = 6 * 1024 * 1024;
const MAX_FOTO: u64 = 15 * 1024 * 1024;
/// As lojas mostram a página completa para navegador; para robô algumas devolvem página vazia.
const NAVEGADOR: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

pub const PAGINAS: &[&str] = &[
    "amazon.com.br",
    "mercadolivre.com.br",
    "mercadolibre.com",
    "shopee.com.br",
    "magazineluiza.com.br",
    "magazinevoce.com.br",
    "shein.com",
    "shein.com.br",
];

pub const FOTOS: &[&str] = &[
    "media-amazon.com",
    "ssl-images-amazon.com",
    "images-amazon.com",
    "mlstatic.com",
    "susercontent.com",
    "shopee.com.br",
    "mlcdn.com.br",
    "magazineluiza.com.br",
    "ltwebstatic.com",
    "shein.com",
];

fn pertence(host: &str, dominio: &str) -> bool {
    host == dominio || host.ends_with(&format!(".{dominio}"))
}

pub fn permitido(url: &Url, lista: &[&str]) -> bool {
    let host = url.host_str().unwrap_or("").to_ascii_lowercase();
    url.scheme() == "https" && lista.iter().any(|d| pertence(&host, d))
}

fn agente() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(TEMPO_LIMITE))
        .http_status_as_error(false)
        .max_redirects(0)
        .user_agent(NAVEGADOR)
        .build()
        .into()
}

fn erro_de_rede(e: ureq::Error) -> String {
    match e {
        ureq::Error::Timeout(_) => "A loja demorou demais para responder.".into(),
        _ => "Sem conexão com a loja.".into(),
    }
}

/// Próximo endereço de um redirecionamento, só se continuar na lista.
pub fn proximo(atual: &Url, status: u16, location: Option<&str>, lista: &[&str]) -> Result<Option<Url>, String> {
    if !(300..400).contains(&status) {
        return Ok(None);
    }
    let novo = location.and_then(|l| atual.join(l).ok()).ok_or("A loja mandou para um endereço inválido.")?;
    if !permitido(&novo, lista) {
        return Err("A loja mandou para fora do site dela.".into());
    }
    Ok(Some(novo))
}

fn baixar(url: &str, lista: &[&str], aceitar: &str, limite: u64) -> Result<(Vec<u8>, String), String> {
    let mut atual = Url::parse(url.trim()).map_err(|_| "Isso não parece um link.".to_string())?;
    if !permitido(&atual, lista) {
        return Err("Esse endereço não é de uma loja atendida.".into());
    }
    let agente = agente();
    for _ in 0..=MAX_SALTOS {
        let mut resposta = agente
            .get(atual.as_str())
            .header("Accept", aceitar)
            .header("Accept-Language", "pt-BR,pt;q=0.9")
            .call()
            .map_err(erro_de_rede)?;
        let status = resposta.status().as_u16();
        let location = resposta.headers().get("location").and_then(|v| v.to_str().ok()).map(str::to_owned);
        if let Some(novo) = proximo(&atual, status, location.as_deref(), lista)? {
            atual = novo;
            continue;
        }
        if status != 200 {
            return Err(format!("A loja não deixou ler a página agora (resposta {status})."));
        }
        let tipo = resposta
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_ascii_lowercase();
        let bytes = resposta
            .body_mut()
            .with_config()
            .limit(limite)
            .read_to_vec()
            .map_err(|_| "A página da loja veio grande demais ou cortada.".to_string())?;
        return Ok((bytes, tipo));
    }
    Err("A loja redirecionou vezes demais.".into())
}

/// HTML da página do produto.
pub fn ler_pagina(url: &str) -> Result<String, String> {
    let (bytes, _) = baixar(url, PAGINAS, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8", MAX_PAGINA)?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

/// Bytes da foto do produto (só imagem).
pub fn baixar_foto(url: &str) -> Result<Vec<u8>, String> {
    let (bytes, tipo) = baixar(url, FOTOS, "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8", MAX_FOTO)?;
    if !tipo.starts_with("image/") {
        return Err("O endereço da foto não trouxe uma imagem.".into());
    }
    Ok(bytes)
}

#[cfg(test)]
mod testes {
    use super::*;

    fn u(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn so_paginas_e_fotos_das_lojas_em_https() {
        assert!(permitido(&u("https://www.amazon.com.br/dp/B0X"), PAGINAS));
        assert!(permitido(&u("https://produto.mercadolivre.com.br/MLB-1"), PAGINAS));
        assert!(permitido(&u("https://br.shein.com/x.html"), PAGINAS));
        assert!(!permitido(&u("http://www.amazon.com.br/dp/B0X"), PAGINAS));
        assert!(!permitido(&u("https://amazon.com.br.golpe.com/x"), PAGINAS));
        assert!(!permitido(&u("https://exemplo.com/x"), PAGINAS));
        assert!(permitido(&u("https://m.media-amazon.com/images/I/a.jpg"), FOTOS));
        assert!(permitido(&u("https://http2.mlstatic.com/D_1.webp"), FOTOS));
        assert!(permitido(&u("https://down-br.img.susercontent.com/file/a"), FOTOS));
        assert!(!permitido(&u("https://www.amazon.com.br/dp/B0X"), FOTOS));
        assert!(!permitido(&u("https://169.254.169.254/latest"), FOTOS));
    }

    #[test]
    fn redirecionamento_so_dentro_da_lista() {
        let a = u("https://www.amazon.com.br/dp/B0X");
        assert_eq!(proximo(&a, 200, None, PAGINAS), Ok(None));
        assert_eq!(
            proximo(&a, 301, Some("/Fone/dp/B0X"), PAGINAS).unwrap().unwrap().as_str(),
            "https://www.amazon.com.br/Fone/dp/B0X"
        );
        assert!(proximo(&a, 302, Some("https://golpe.com/"), PAGINAS).is_err());
        assert!(proximo(&a, 302, None, PAGINAS).is_err());
    }

    #[test]
    fn recusa_endereco_fora_da_lista_sem_rede() {
        assert!(ler_pagina("https://exemplo.com/").is_err());
        assert!(baixar_foto("https://www.amazon.com.br/dp/B0X").is_err());
        assert!(ler_pagina("nada").is_err());
    }
}
