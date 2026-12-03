//! Rede das lojas que não pode ficar na tela:
//! - API oficial de afiliados da Shopee (`generateShortLink`). A senha da API fica no Cofre do Windows e só é
//!   lida aqui, do lado Rust: a tela nunca recebe o valor de volta.
//! - Abrir link encurtado de loja (amzn.to, meli.la, s.shopee.com.br...) só até descobrir para qual loja ele leva.
//!   Segue os redirecionamentos um a um e para no primeiro endereço que já não é encurtador: a página da loja
//!   em si nunca é baixada.
//!
//! Montagem da requisição e leitura da resposta são funções puras, testadas sem rede.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::Url;

pub const SHOPEE_API: &str = "https://open-api.affiliate.shopee.com.br/graphql";
/// A Shopee aceita até 5 sub_ids por link (aparecem no relatório de conversões).
pub const MAX_SUB_IDS: usize = 5;
const TEMPO_LIMITE: Duration = Duration::from_secs(12);
const MAX_SALTOS: usize = 5;
const AGENTE: &str = concat!("VitrineStudio/", env!("CARGO_PKG_VERSION"));

/// Encurtadores oficiais das lojas atendidas. Mesma lista de `packages/lojas` (o teste de contrato confere).
pub const ENCURTADORES: &[&str] =
    &["amzn.to", "a.co", "meli.la", "s.shopee.com.br", "shp.ee", "shope.ee", "divulgador.magalu.com"];

// ---------- Shopee ----------

pub fn app_id_valido(app_id: &str) -> bool {
    (4..=20).contains(&app_id.len()) && app_id.chars().all(|c| c.is_ascii_digit())
}

/// Sub_id só com letras e números (a Shopee junta os sub_ids com hífen no relatório).
pub fn sub_id_valido(sub_id: &str) -> bool {
    (1..=50).contains(&sub_id.len()) && sub_id.chars().all(|c| c.is_ascii_alphanumeric())
}

fn host_de(url: &Url) -> String {
    url.host_str().unwrap_or("").trim_start_matches("www.").to_ascii_lowercase()
}

fn pertence(host: &str, dominio: &str) -> bool {
    host == dominio || host.ends_with(&format!(".{dominio}"))
}

/// Link de produto da Shopee Brasil (o link da loja, não o encurtado).
pub fn eh_link_shopee(url: &str) -> bool {
    match Url::parse(url) {
        Ok(u) => u.scheme() == "https" && pertence(&host_de(&u), "shopee.com.br") && host_de(&u) != "s.shopee.com.br",
        Err(_) => false,
    }
}

/// `SHA256(AppId + Timestamp + Corpo + Senha)` em hexadecimal, como a documentação da Shopee pede.
pub fn assinatura_shopee(app_id: &str, ts: u64, corpo: &str, segredo: &str) -> String {
    let mut h = Sha256::new();
    h.update(app_id.as_bytes());
    h.update(ts.to_string().as_bytes());
    h.update(corpo.as_bytes());
    h.update(segredo.as_bytes());
    hex::encode(h.finalize())
}

pub fn cabecalho_shopee(app_id: &str, ts: u64, corpo: &str, segredo: &str) -> String {
    format!(
        "SHA256 Credential={app_id}, Timestamp={ts}, Signature={}",
        assinatura_shopee(app_id, ts, corpo, segredo)
    )
}

/// Corpo JSON do pedido de link curto. Os textos entram como string JSON, que também é string válida em GraphQL.
pub fn corpo_link_curto(url: &str, sub_ids: &[String]) -> Result<String, String> {
    if !eh_link_shopee(url) {
        return Err("Esse link não é de um produto da Shopee.".into());
    }
    if sub_ids.len() > MAX_SUB_IDS || !sub_ids.iter().all(|s| sub_id_valido(s)) {
        return Err("Sub_ids inválidos para a Shopee.".into());
    }
    let url_json = serde_json::to_string(url).map_err(|e| e.to_string())?;
    let subs_json = serde_json::to_string(sub_ids).map_err(|e| e.to_string())?;
    let consulta =
        format!("mutation{{generateShortLink(input:{{originUrl:{url_json},subIds:{subs_json}}}){{shortLink}}}}");
    serde_json::to_string(&serde_json::json!({ "query": consulta })).map_err(|e| e.to_string())
}

/// Mensagem em português para os códigos de erro da API da Shopee.
pub fn explicar_erro_shopee(codigo: Option<i64>, mensagem: &str) -> String {
    match codigo {
        Some(10020) => "A Shopee recusou a assinatura. Confira o App ID, a senha da API e o relógio do Windows.".into(),
        Some(10030) => "A Shopee pediu uma pausa (muitos pedidos seguidos). Tente de novo em alguns minutos.".into(),
        Some(10031) | Some(10035) => "Esta conta ainda não tem acesso à API de afiliados da Shopee.".into(),
        Some(10032) | Some(10033) | Some(10034) => "A Shopee recusou a conta de afiliado (inválida ou bloqueada).".into(),
        Some(11001) => "A Shopee não aceitou este link de produto.".into(),
        _ if mensagem.is_empty() => "A Shopee devolveu um erro sem explicação. Tente de novo.".into(),
        _ => format!("A Shopee devolveu um erro: {mensagem}"),
    }
}

/// Lê a resposta da Shopee: o link curto, ou o erro explicado.
pub fn ler_resposta_link_curto(status: u16, corpo: &str) -> Result<String, String> {
    let json: Value = serde_json::from_str(corpo).unwrap_or(Value::Null);
    if let Some(erro) = json.get("errors").and_then(Value::as_array).and_then(|e| e.first()) {
        let codigo = erro.pointer("/extensions/code").and_then(Value::as_i64);
        let msg = erro
            .pointer("/extensions/message")
            .or_else(|| erro.get("message"))
            .and_then(Value::as_str)
            .unwrap_or("");
        return Err(explicar_erro_shopee(codigo, msg));
    }
    if !(200..300).contains(&status) {
        return Err(format!("A Shopee respondeu {status}. Tente de novo em alguns minutos."));
    }
    let curto = json.pointer("/data/generateShortLink/shortLink").and_then(Value::as_str).unwrap_or("");
    match Url::parse(curto) {
        Ok(u) if u.scheme() == "https" => Ok(u.to_string()),
        _ => Err("A Shopee não devolveu o link curto.".into()),
    }
}

fn agente() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(TEMPO_LIMITE))
        .http_status_as_error(false)
        .max_redirects(0)
        .user_agent(AGENTE)
        .build()
        .into()
}

fn agora() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn erro_de_rede(e: ureq::Error) -> String {
    match e {
        ureq::Error::Timeout(_) => "A loja demorou demais para responder. Tente de novo.".into(),
        _ => "Sem conexão com a loja. Confira a internet e tente de novo.".into(),
    }
}

/// Pede à Shopee o link curto de afiliado (s.shopee.com.br/...) com os sub_ids do canal.
pub fn pedir_link_curto(app_id: &str, segredo: &str, url: &str, sub_ids: &[String]) -> Result<String, String> {
    if !app_id_valido(app_id) {
        return Err("App ID da Shopee inválido. Confira em Configurações.".into());
    }
    let corpo = corpo_link_curto(url, sub_ids)?;
    let ts = agora();
    let mut resposta = agente()
        .post(SHOPEE_API)
        .header("Content-Type", "application/json")
        .header("Authorization", &cabecalho_shopee(app_id, ts, &corpo, segredo))
        .send(&corpo)
        .map_err(erro_de_rede)?;
    let status = resposta.status().as_u16();
    let texto = resposta.body_mut().with_config().limit(64 * 1024).read_to_string().unwrap_or_default();
    ler_resposta_link_curto(status, &texto)
}

// ---------- Links encurtados ----------

pub fn eh_encurtador(url: &Url) -> bool {
    matches!(url.scheme(), "https" | "http") && ENCURTADORES.contains(&host_de(url).as_str())
}

/// Próximo endereço de um redirecionamento (Location relativo ou absoluto). None se não for redirecionamento.
pub fn proximo_salto(atual: &Url, status: u16, location: Option<&str>) -> Option<Url> {
    if !(300..400).contains(&status) {
        return None;
    }
    let novo = atual.join(location?).ok()?;
    matches!(novo.scheme(), "https" | "http").then_some(novo)
}

/// Abre um link encurtado de loja e devolve o endereço da loja para onde ele leva.
pub fn abrir_encurtado(url: &str) -> Result<String, String> {
    let mut atual = Url::parse(url.trim()).map_err(|_| "Isso não parece um link.".to_string())?;
    if !eh_encurtador(&atual) {
        return Err("Esse link não é de um encurtador de loja atendida.".into());
    }
    let agente = agente();
    for _ in 0..MAX_SALTOS {
        let resposta = agente.get(atual.as_str()).call().map_err(erro_de_rede)?;
        let status = resposta.status().as_u16();
        let location = resposta.headers().get("location").and_then(|v| v.to_str().ok()).map(str::to_owned);
        atual = proximo_salto(&atual, status, location.as_deref())
            .ok_or_else(|| "O link encurtado não levou a uma loja (pode ter expirado).".to_string())?;
        if !eh_encurtador(&atual) {
            return Ok(atual.to_string());
        }
    }
    Err("O link encurtado deu voltas demais. Abra no navegador e cole o endereço da loja.".into())
}

// ---------- Senha da API no Cofre ----------

/// Lojas que têm senha de API guardada no Cofre (as outras só usam tag/ID, que ficam no banco).
pub const LOJAS_COM_SEGREDO: &[&str] = &["shopee"];

fn perfil_valido(perfil: &str) -> bool {
    perfil.len() == 36 && perfil.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
}

/// Nome da credencial no Cofre: `loja-<loja>-<perfil>`. Não começa com `sb-`, então a tela não lê pelo `cofre_ler`.
pub fn nome_segredo(loja: &str, perfil: &str) -> Result<String, String> {
    if !LOJAS_COM_SEGREDO.contains(&loja) {
        return Err("Essa loja não usa senha de API.".into());
    }
    if !perfil_valido(perfil) {
        return Err("Perfil inválido.".into());
    }
    Ok(format!("loja-{loja}-{}", perfil.to_ascii_lowercase()))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn assinatura_igual_ao_calculo_da_documentacao() {
        // Calculado à parte: printf '1231700000000{}abc' | sha256sum
        assert_eq!(
            assinatura_shopee("123", 1_700_000_000, "{}", "abc"),
            "1a49ed3b9b2d40933c0eba9e68d3722fe7fa4e60a039c05ce57845ba58736684"
        );
        let cab = cabecalho_shopee("123", 1_700_000_000, "{}", "abc");
        assert_eq!(
            cab,
            "SHA256 Credential=123, Timestamp=1700000000, Signature=1a49ed3b9b2d40933c0eba9e68d3722fe7fa4e60a039c05ce57845ba58736684"
        );
    }

    #[test]
    fn corpo_do_link_curto_leva_url_e_sub_ids_escapados() {
        let corpo = corpo_link_curto(
            "https://shopee.com.br/Fone-\"x\"-i.1.2",
            &["telegram".into(), "f7k2pst".into()],
        )
        .unwrap();
        let json: Value = serde_json::from_str(&corpo).unwrap();
        assert_eq!(
            json["query"],
            r#"mutation{generateShortLink(input:{originUrl:"https://shopee.com.br/Fone-\"x\"-i.1.2",subIds:["telegram","f7k2pst"]}){shortLink}}"#
        );
    }

    #[test]
    fn recusa_link_que_nao_e_da_shopee_e_sub_id_estranho() {
        assert!(corpo_link_curto("https://amazon.com.br/dp/B000000000", &[]).is_err());
        assert!(corpo_link_curto("http://shopee.com.br/x", &[]).is_err());
        assert!(corpo_link_curto("https://s.shopee.com.br/abc", &[]).is_err());
        assert!(corpo_link_curto("https://shopee.com.br.golpe.com/x", &[]).is_err());
        assert!(corpo_link_curto("https://shopee.com.br/x", &["com-hifen".into()]).is_err());
        let seis: Vec<String> = (0..6).map(|i| format!("s{i}")).collect();
        assert!(corpo_link_curto("https://shopee.com.br/x", &seis).is_err());
        assert!(corpo_link_curto("https://shopee.com.br/x", &seis[..5]).is_ok());
    }

    #[test]
    fn le_o_link_curto_da_resposta() {
        let ok = r#"{"data":{"generateShortLink":{"shortLink":"https://s.shopee.com.br/AbC123"}}}"#;
        assert_eq!(ler_resposta_link_curto(200, ok).unwrap(), "https://s.shopee.com.br/AbC123");
        assert!(ler_resposta_link_curto(200, r#"{"data":{"generateShortLink":{"shortLink":"javascript:x"}}}"#).is_err());
        assert!(ler_resposta_link_curto(200, "não é json").is_err());
        assert_eq!(
            ler_resposta_link_curto(502, "").unwrap_err(),
            "A Shopee respondeu 502. Tente de novo em alguns minutos."
        );
    }

    #[test]
    fn explica_os_erros_da_shopee() {
        let assinatura = r#"{"errors":[{"message":"error","extensions":{"code":10020,"message":"Invalid Signature"}}]}"#;
        assert!(ler_resposta_link_curto(200, assinatura).unwrap_err().contains("assinatura"));
        let sem_acesso = r#"{"errors":[{"message":"x","extensions":{"code":10035,"message":"No API Access"}}]}"#;
        assert!(ler_resposta_link_curto(403, sem_acesso).unwrap_err().contains("ainda não tem acesso"));
        let outro = r#"{"errors":[{"message":"algo raro"}]}"#;
        assert_eq!(ler_resposta_link_curto(200, outro).unwrap_err(), "A Shopee devolveu um erro: algo raro");
    }

    #[test]
    fn valida_app_id_e_sub_id() {
        assert!(app_id_valido("18300000001"));
        assert!(!app_id_valido("abc123"));
        assert!(!app_id_valido(""));
        assert!(sub_id_valido("stories"));
        assert!(!sub_id_valido("com espaço"));
        assert!(!sub_id_valido(&"a".repeat(51)));
    }

    #[test]
    fn reconhece_encurtadores_e_segue_o_salto() {
        let u = Url::parse("https://amzn.to/3abc").unwrap();
        assert!(eh_encurtador(&u));
        assert!(eh_encurtador(&Url::parse("https://www.meli.la/x").unwrap()));
        assert!(!eh_encurtador(&Url::parse("https://amazon.com.br/dp/B000000000").unwrap()));
        assert!(!eh_encurtador(&Url::parse("https://amzn.to.golpe.com/x").unwrap()));

        let destino = proximo_salto(&u, 301, Some("https://www.amazon.com.br/dp/B0TESTE123?tag=outro-20")).unwrap();
        assert_eq!(destino.host_str(), Some("www.amazon.com.br"));
        let relativo = proximo_salto(&u, 302, Some("/outro")).unwrap();
        assert_eq!(relativo.as_str(), "https://amzn.to/outro");
        assert!(proximo_salto(&u, 200, Some("https://x.com")).is_none());
        assert!(proximo_salto(&u, 301, None).is_none());
        assert!(proximo_salto(&u, 301, Some("javascript:alert(1)")).is_none());
    }

    #[test]
    fn abrir_recusa_o_que_nao_e_encurtador_sem_ir_na_rede() {
        assert!(abrir_encurtado("https://shopee.com.br/x").is_err());
        assert!(abrir_encurtado("oi").is_err());
    }

    #[test]
    fn nome_do_segredo_no_cofre() {
        let perfil = "0b7f3c2e-1a2b-4c3d-8e9f-001122334455";
        assert_eq!(nome_segredo("shopee", perfil).unwrap(), format!("loja-shopee-{perfil}"));
        assert!(crate::cofre::chave_valida(&nome_segredo("shopee", perfil).unwrap()));
        assert!(nome_segredo("amazon", perfil).is_err());
        assert!(nome_segredo("shopee", "../../x").is_err());
        assert!(!crate::cofre::chave_de_sessao(&nome_segredo("shopee", perfil).unwrap()));
    }
}
