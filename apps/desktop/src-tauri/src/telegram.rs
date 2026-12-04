//! Envio para o canal do Telegram pelo bot oficial (Bot API).
//!
//! O token do bot fica no Cofre do Windows (`telegram-<perfil>`), é lido aqui e nunca volta para a tela.
//! A tela manda só o @ ou o id do canal, a legenda e o PNG da arte.
//! Montagem do pedido e leitura da resposta ficam separadas da rede para serem testadas sem internet.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;

pub const API: &str = "https://api.telegram.org";
/// Limite do Telegram para a legenda de uma foto (em unidades UTF-16, como o JavaScript conta).
pub const MAX_LEGENDA: usize = 1024;
/// O Telegram aceita foto de até 10 MB.
pub const MAX_FOTO: usize = 10 * 1024 * 1024;
const TEMPO_CONFERIR: Duration = Duration::from_secs(15);
const TEMPO_ENVIO: Duration = Duration::from_secs(60);
const AGENTE: &str = concat!("VitrineStudio/", env!("CARGO_PKG_VERSION"));

/// Token do @BotFather: `123456789:AA...` (número do bot, dois-pontos, 35 letras e números).
pub fn token_valido(token: &str) -> bool {
    let Some((numero, chave)) = token.split_once(':') else {
        return false;
    };
    (5..=15).contains(&numero.len())
        && numero.chars().all(|c| c.is_ascii_digit())
        && (30..=60).contains(&chave.len())
        && chave.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
}

/// Canal: `@nome_do_canal` (5 a 32 letras, números e _) ou o id numérico (`-100...`, canal privado).
pub fn canal_valido(canal: &str) -> bool {
    if let Some(nome) = canal.strip_prefix('@') {
        return (5..=32).contains(&nome.len())
            && nome.starts_with(|c: char| c.is_ascii_alphabetic())
            && nome.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    }
    let numero = canal.strip_prefix('-').unwrap_or(canal);
    (5..=20).contains(&numero.len()) && numero.chars().all(|c| c.is_ascii_digit())
}

/// Aceita o que a pessoa costuma colar (`t.me/canal`, `https://t.me/canal`, `canal`) e devolve `@canal`.
pub fn normalizar_canal(texto: &str) -> Result<String, String> {
    let t = texto.trim();
    let sem_endereco = t
        .strip_prefix("https://")
        .or_else(|| t.strip_prefix("http://"))
        .unwrap_or(t);
    let sem_endereco = sem_endereco.strip_prefix("t.me/").or_else(|| sem_endereco.strip_prefix("telegram.me/")).unwrap_or(sem_endereco);
    let sem_barra = sem_endereco.trim_end_matches('/');
    let canal = if sem_barra.starts_with('@') || sem_barra.starts_with('-') || sem_barra.chars().all(|c| c.is_ascii_digit()) {
        sem_barra.to_string()
    } else {
        format!("@{sem_barra}")
    };
    if canal_valido(&canal) {
        Ok(canal)
    } else {
        Err("Esse não parece o @ de um canal do Telegram (ex.: @achadinhos_da_jose).".into())
    }
}

pub fn nome_segredo(perfil: &str) -> Result<String, String> {
    if perfil.len() == 36 && perfil.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        Ok(format!("telegram-{}", perfil.to_ascii_lowercase()))
    } else {
        Err("Perfil inválido.".into())
    }
}

/// O que a tela manda para publicar: os dados em JSON e o PNG cru, no mesmo pedido.
/// Formato: 4 bytes com o tamanho do JSON (big-endian), o JSON, e o PNG.
#[derive(Debug, Deserialize, PartialEq, Eq)]
pub struct PedidoPublicar {
    pub perfil: String,
    pub canal: String,
    pub legenda: String,
}

pub fn separar_pedido(corpo: &[u8]) -> Result<(PedidoPublicar, &[u8]), String> {
    const INVALIDO: &str = "O pedido de publicação chegou incompleto.";
    let tamanho = corpo.get(..4).ok_or(INVALIDO)?;
    let n = u32::from_be_bytes([tamanho[0], tamanho[1], tamanho[2], tamanho[3]]) as usize;
    if n > 64 * 1024 {
        return Err(INVALIDO.into());
    }
    let json = corpo.get(4..4 + n).ok_or(INVALIDO)?;
    let pedido: PedidoPublicar = serde_json::from_slice(json).map_err(|_| INVALIDO.to_string())?;
    Ok((pedido, &corpo[4 + n..]))
}

pub fn conferir_legenda(legenda: &str) -> Result<(), String> {
    let tamanho = legenda.encode_utf16().count();
    if tamanho > MAX_LEGENDA {
        return Err(format!(
            "O texto tem {tamanho} caracteres e o Telegram aceita até {MAX_LEGENDA} junto com a foto. Encurte o texto."
        ));
    }
    Ok(())
}

pub fn conferir_png(png: &[u8]) -> Result<(), String> {
    if !png.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Err("A arte não chegou como PNG.".into());
    }
    if png.len() > MAX_FOTO {
        return Err("A arte passou de 10 MB, o limite do Telegram.".into());
    }
    Ok(())
}

/// Corpo multipart/form-data do sendPhoto: campos de texto + a foto.
pub fn corpo_multipart(fronteira: &str, campos: &[(&str, &str)], foto: &[u8]) -> Vec<u8> {
    let mut corpo = Vec::with_capacity(foto.len() + 1024);
    for (nome, valor) in campos {
        corpo.extend_from_slice(format!("--{fronteira}\r\nContent-Disposition: form-data; name=\"{nome}\"\r\n\r\n").as_bytes());
        corpo.extend_from_slice(valor.as_bytes());
        corpo.extend_from_slice(b"\r\n");
    }
    corpo.extend_from_slice(
        format!("--{fronteira}\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"oferta.png\"\r\nContent-Type: image/png\r\n\r\n")
            .as_bytes(),
    );
    corpo.extend_from_slice(foto);
    corpo.extend_from_slice(format!("\r\n--{fronteira}--\r\n").as_bytes());
    corpo
}

/// Fronteira que não aparece na foto nem na legenda.
pub fn escolher_fronteira(foto: &[u8], legenda: &str) -> String {
    let mut n: u64 = 0x5eed_7e1e_9a3d;
    loop {
        let fronteira = format!("----VitrineStudio{n:016x}");
        let f = fronteira.as_bytes();
        if !legenda.contains(&fronteira) && !foto.windows(f.len()).any(|w| w == f) {
            return fronteira;
        }
        n = n.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
    }
}

/// Resposta do Bot API: `{"ok":true,"result":...}` ou `{"ok":false,"error_code":403,"description":"..."}`.
pub fn ler_resposta(status: u16, texto: &str) -> Result<Value, String> {
    let json: Value = serde_json::from_str(texto).unwrap_or(Value::Null);
    if json.get("ok").and_then(Value::as_bool) == Some(true) {
        return Ok(json.get("result").cloned().unwrap_or(Value::Null));
    }
    let codigo = json.get("error_code").and_then(Value::as_i64).unwrap_or(i64::from(status));
    let descricao = json.get("description").and_then(Value::as_str).unwrap_or("");
    let espera = json.pointer("/parameters/retry_after").and_then(Value::as_i64);
    Err(explicar_erro(codigo, descricao, espera))
}

pub fn explicar_erro(codigo: i64, descricao: &str, espera: Option<i64>) -> String {
    let d = descricao.to_ascii_lowercase();
    if codigo == 401 || (codigo == 404 && d.contains("not found") && !d.contains("chat")) {
        return "O token do bot não confere. Crie de novo no @BotFather e cole em Canais › Ligar o bot.".into();
    }
    if codigo == 429 {
        let segundos = espera.unwrap_or(30);
        return format!("O Telegram pediu para esperar {segundos} segundos antes de publicar de novo.");
    }
    if d.contains("chat not found") {
        return "Canal não encontrado. Confira o @ do canal em Canais e se o bot foi adicionado a ele.".into();
    }
    if codigo == 403
        || d.contains("not enough rights")
        || d.contains("administrator")
        || d.contains("not a member")
        || d.contains("kicked")
    {
        return "O bot não pode publicar no canal. No Telegram: canal › Administradores › adicione o bot com a permissão \"Publicar mensagens\".".into();
    }
    if d.contains("caption is too long") {
        return format!("O texto passou de {MAX_LEGENDA} caracteres, o limite do Telegram junto com a foto. Encurte o texto.");
    }
    if d.contains("photo_invalid_dimensions") || d.contains("image_process_failed") {
        return "O Telegram não aceitou a imagem. Salve a arte em PNG e confira se ela abre.".into();
    }
    if descricao.is_empty() {
        format!("O Telegram respondeu {codigo}. Tente de novo em alguns minutos.")
    } else {
        format!("O Telegram recusou: {descricao}")
    }
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StatusBot {
    /// @ do bot.
    pub bot: String,
    /// Nome do canal como aparece no Telegram.
    pub canal: String,
    /// @ do canal (canal público) ou nada (canal privado).
    pub canal_publico: Option<String>,
    pub administrador: bool,
    pub pode_publicar: bool,
}

/// Junta getMe, getChat e getChatMember num resumo para a tela.
pub fn montar_status(eu: &Value, chat: &Value, membro: &Value) -> Result<StatusBot, String> {
    if chat.get("type").and_then(Value::as_str) != Some("channel") {
        return Err("Esse @ é de um grupo ou de uma pessoa, não de um canal. O espelho das ofertas é o canal.".into());
    }
    let bot = eu.get("username").and_then(Value::as_str).unwrap_or_default();
    let status = membro.get("status").and_then(Value::as_str).unwrap_or_default();
    let administrador = matches!(status, "administrator" | "creator");
    let pode_publicar =
        status == "creator" || (administrador && membro.get("can_post_messages").and_then(Value::as_bool) == Some(true));
    Ok(StatusBot {
        bot: format!("@{bot}"),
        canal: chat.get("title").and_then(Value::as_str).unwrap_or_default().to_string(),
        canal_publico: chat.get("username").and_then(Value::as_str).map(|u| format!("@{u}")),
        administrador,
        pode_publicar,
    })
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", tag = "resultado")]
pub enum Envio {
    /// Saiu: id da mensagem e, em canal público, o endereço dela (t.me/canal/123).
    Publicado { mensagem: i64, endereco: Option<String> },
    /// A rede caiu depois de mandar: não dá para saber se saiu.
    Incerto { motivo: String },
}

pub fn ler_envio(resultado: &Value) -> Result<Envio, String> {
    let mensagem = resultado
        .get("message_id")
        .and_then(Value::as_i64)
        .ok_or("O Telegram não devolveu o número da mensagem.")?;
    let endereco = resultado
        .pointer("/chat/username")
        .and_then(Value::as_str)
        .map(|u| format!("https://t.me/{u}/{mensagem}"));
    Ok(Envio::Publicado { mensagem, endereco })
}

/// Erro de rede antes de o pedido sair (nome, conexão) é falha certa; depois disso, o envio fica incerto.
pub fn rede_depois_de_enviar(e: &ureq::Error) -> bool {
    use ureq::Timeout as T;
    match e {
        ureq::Error::Timeout(t) => !matches!(t, T::Resolve | T::Connect),
        ureq::Error::HostNotFound | ureq::Error::ConnectionFailed | ureq::Error::Tls(_) => false,
        ureq::Error::Io(_) => true,
        _ => false,
    }
}

fn agente(tempo: Duration) -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(tempo))
        .http_status_as_error(false)
        .max_redirects(0)
        .user_agent(AGENTE)
        .build()
        .into()
}

const SEM_INTERNET: &str = "Sem conexão com o Telegram. Confira a internet e tente de novo.";

fn chamar(token: &str, metodo: &str, parametros: &[(&str, &str)]) -> Result<Value, String> {
    let mut pedido = agente(TEMPO_CONFERIR).get(format!("{API}/bot{token}/{metodo}"));
    for (nome, valor) in parametros {
        pedido = pedido.query(*nome, *valor);
    }
    let mut resposta = pedido.call().map_err(|_| SEM_INTERNET.to_string())?;
    let status = resposta.status().as_u16();
    let texto = resposta.body_mut().with_config().limit(256 * 1024).read_to_string().unwrap_or_default();
    ler_resposta(status, &texto)
}

/// Confere se o bot existe, se o canal existe e se o bot pode publicar nele.
pub fn conferir(token: &str, canal: &str) -> Result<StatusBot, String> {
    let eu = chamar(token, "getMe", &[])?;
    let chat = chamar(token, "getChat", &[("chat_id", canal)])?;
    let id_bot = eu.get("id").and_then(Value::as_i64).unwrap_or_default().to_string();
    let membro = chamar(token, "getChatMember", &[("chat_id", canal), ("user_id", &id_bot)])?;
    montar_status(&eu, &chat, &membro)
}

/// Publica a arte com a legenda no canal.
pub fn publicar(token: &str, canal: &str, legenda: &str, png: &[u8]) -> Result<Envio, String> {
    conferir_legenda(legenda)?;
    conferir_png(png)?;
    let fronteira = escolher_fronteira(png, legenda);
    let corpo = corpo_multipart(&fronteira, &[("chat_id", canal), ("caption", legenda)], png);
    let resposta = agente(TEMPO_ENVIO)
        .post(format!("{API}/bot{token}/sendPhoto"))
        .header("Content-Type", &format!("multipart/form-data; boundary={fronteira}"))
        .send(&corpo[..]);
    let mut resposta = match resposta {
        Ok(r) => r,
        Err(e) if rede_depois_de_enviar(&e) => {
            return Ok(Envio::Incerto {
                motivo: "A internet caiu durante o envio. Confira no canal se a oferta saiu antes de publicar de novo.".into(),
            })
        }
        Err(_) => return Err(SEM_INTERNET.into()),
    };
    let status = resposta.status().as_u16();
    let texto = match resposta.body_mut().with_config().limit(256 * 1024).read_to_string() {
        Ok(t) => t,
        Err(_) if (200..300).contains(&status) => {
            return Ok(Envio::Incerto {
                motivo: "O Telegram recebeu, mas a resposta não chegou inteira. Confira no canal se a oferta saiu.".into(),
            })
        }
        Err(_) => String::new(),
    };
    ler_envio(&ler_resposta(status, &texto)?)
}

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::json;

    const TOKEN: &str = "123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0";

    #[test]
    fn token_do_botfather() {
        assert!(token_valido(TOKEN));
        assert!(!token_valido("123456789AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0"));
        assert!(!token_valido("abc:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0"));
        assert!(!token_valido("123456789:curto"));
        assert!(!token_valido("123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDs/aw0"));
    }

    #[test]
    fn canal_aceita_o_que_a_pessoa_cola() {
        assert_eq!(normalizar_canal("@achadinhos_da_jose").unwrap(), "@achadinhos_da_jose");
        assert_eq!(normalizar_canal(" https://t.me/achadinhos_da_jose/ ").unwrap(), "@achadinhos_da_jose");
        assert_eq!(normalizar_canal("t.me/achadinhos_da_jose").unwrap(), "@achadinhos_da_jose");
        assert_eq!(normalizar_canal("achadinhos_da_jose").unwrap(), "@achadinhos_da_jose");
        assert_eq!(normalizar_canal("-1001234567890").unwrap(), "-1001234567890");
        assert!(normalizar_canal("@abc").is_err());
        assert!(normalizar_canal("@1canal").is_err());
        assert!(normalizar_canal("https://t.me/+AbCdEf123").is_err());
        assert!(normalizar_canal("canal com espaço").is_err());
    }

    #[test]
    fn segredo_por_perfil() {
        assert_eq!(
            nome_segredo("0B7F3C2E-1A2B-4C3D-8E9F-001122334455").unwrap(),
            "telegram-0b7f3c2e-1a2b-4c3d-8e9f-001122334455"
        );
        assert!(nome_segredo("../perfil").is_err());
    }

    #[test]
    fn pedido_com_json_e_png_no_mesmo_corpo() {
        let json = r#"{"perfil":"p","canal":"@canal_x","legenda":"🔥 Fone\n👉 https://x"}"#;
        let mut corpo = (json.len() as u32).to_be_bytes().to_vec();
        corpo.extend_from_slice(json.as_bytes());
        corpo.extend_from_slice(b"PNG");
        let (pedido, png) = separar_pedido(&corpo).unwrap();
        assert_eq!(pedido, PedidoPublicar { perfil: "p".into(), canal: "@canal_x".into(), legenda: "🔥 Fone\n👉 https://x".into() });
        assert_eq!(png, b"PNG");
        assert!(separar_pedido(&[0, 0]).is_err());
        assert!(separar_pedido(&[0, 0, 0, 50, b'{']).is_err());
        assert!(separar_pedido(&[0, 0, 0, 2, b'{', b'}']).is_err());
        assert!(separar_pedido(&[0xFF, 0xFF, 0xFF, 0xFF]).is_err());
    }

    #[test]
    fn legenda_conta_como_o_telegram() {
        assert!(conferir_legenda(&"a".repeat(1024)).is_ok());
        assert!(conferir_legenda(&"a".repeat(1025)).is_err());
        // Emoji conta 2 (UTF-16), como no JavaScript.
        assert!(conferir_legenda(&"🔥".repeat(512)).is_ok());
        assert!(conferir_legenda(&"🔥".repeat(513)).is_err());
    }

    #[test]
    fn so_png_de_ate_10_mb() {
        let png = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3];
        assert!(conferir_png(&png).is_ok());
        assert!(conferir_png(b"GIF89a").is_err());
        let mut grande = png.to_vec();
        grande.resize(MAX_FOTO + 1, 0);
        assert!(conferir_png(&grande).is_err());
    }

    #[test]
    fn multipart_com_campos_e_foto() {
        let corpo = corpo_multipart("XYZ", &[("chat_id", "@canal"), ("caption", "🔥 Oi")], b"PNGDATA");
        let texto = String::from_utf8_lossy(&corpo);
        assert!(texto.starts_with("--XYZ\r\nContent-Disposition: form-data; name=\"chat_id\"\r\n\r\n@canal\r\n"));
        assert!(texto.contains("name=\"caption\"\r\n\r\n🔥 Oi\r\n"));
        assert!(texto.contains("name=\"photo\"; filename=\"oferta.png\"\r\nContent-Type: image/png\r\n\r\nPNGDATA\r\n--XYZ--\r\n"));
    }

    #[test]
    fn fronteira_nunca_aparece_dentro_da_foto() {
        let primeira = escolher_fronteira(b"", "");
        let foto = format!("aaa{primeira}bbb");
        let outra = escolher_fronteira(foto.as_bytes(), "");
        assert_ne!(primeira, outra);
        assert!(!foto.contains(&outra));
    }

    #[test]
    fn resposta_ok_e_mensagem_publicada() {
        let r = ler_resposta(200, r#"{"ok":true,"result":{"message_id":42,"chat":{"id":-100,"type":"channel","username":"achadinhos_da_jose"}}}"#).unwrap();
        assert_eq!(
            ler_envio(&r).unwrap(),
            Envio::Publicado { mensagem: 42, endereco: Some("https://t.me/achadinhos_da_jose/42".into()) }
        );
        let privado = ler_resposta(200, r#"{"ok":true,"result":{"message_id":7,"chat":{"id":-100,"type":"channel"}}}"#).unwrap();
        assert_eq!(ler_envio(&privado).unwrap(), Envio::Publicado { mensagem: 7, endereco: None });
        assert!(ler_envio(&json!({})).is_err());
    }

    #[test]
    fn envio_vira_json_com_os_nomes_da_tela() {
        let json = serde_json::to_value(Envio::Publicado { mensagem: 1, endereco: None }).unwrap();
        assert_eq!(json, json!({"resultado": "publicado", "mensagem": 1, "endereco": null}));
        let incerto = serde_json::to_value(Envio::Incerto { motivo: "x".into() }).unwrap();
        assert_eq!(incerto, json!({"resultado": "incerto", "motivo": "x"}));
    }

    #[test]
    fn erros_do_telegram_em_portugues() {
        assert!(ler_resposta(401, r#"{"ok":false,"error_code":401,"description":"Unauthorized"}"#).unwrap_err().contains("token do bot"));
        assert!(ler_resposta(404, r#"{"ok":false,"error_code":404,"description":"Not Found"}"#).unwrap_err().contains("token do bot"));
        assert!(ler_resposta(400, r#"{"ok":false,"error_code":400,"description":"Bad Request: chat not found"}"#).unwrap_err().contains("Canal não encontrado"));
        assert!(ler_resposta(403, r#"{"ok":false,"error_code":403,"description":"Forbidden: bot is not a member of the channel chat"}"#)
            .unwrap_err()
            .contains("Publicar mensagens"));
        assert!(ler_resposta(400, r#"{"ok":false,"error_code":400,"description":"Bad Request: not enough rights to send photos to the chat"}"#)
            .unwrap_err()
            .contains("Publicar mensagens"));
        assert_eq!(
            ler_resposta(429, r#"{"ok":false,"error_code":429,"description":"Too Many Requests: retry after 17","parameters":{"retry_after":17}}"#).unwrap_err(),
            "O Telegram pediu para esperar 17 segundos antes de publicar de novo."
        );
        assert!(ler_resposta(400, r#"{"ok":false,"error_code":400,"description":"Bad Request: message caption is too long"}"#).unwrap_err().contains("1024"));
        assert!(ler_resposta(502, "<html>Bad Gateway</html>").unwrap_err().contains("502"));
    }

    #[test]
    fn status_do_bot_no_canal() {
        let eu = json!({"id": 123, "is_bot": true, "username": "josebot"});
        let canal = json!({"id": -100, "type": "channel", "title": "Achadinhos da José", "username": "achadinhos_da_jose"});
        let admin = json!({"status": "administrator", "can_post_messages": true});
        assert_eq!(
            montar_status(&eu, &canal, &admin).unwrap(),
            StatusBot {
                bot: "@josebot".into(),
                canal: "Achadinhos da José".into(),
                canal_publico: Some("@achadinhos_da_jose".into()),
                administrador: true,
                pode_publicar: true
            }
        );
        let sem_permissao = json!({"status": "administrator", "can_post_messages": false});
        assert!(!montar_status(&eu, &canal, &sem_permissao).unwrap().pode_publicar);
        let membro = json!({"status": "member"});
        let s = montar_status(&eu, &canal, &membro).unwrap();
        assert!(!s.administrador && !s.pode_publicar);
        let grupo = json!({"id": -100, "type": "supergroup", "title": "Grupo"});
        assert!(montar_status(&eu, &grupo, &admin).unwrap_err().contains("não de um canal"));
    }

    #[test]
    fn status_vira_json_com_os_nomes_da_tela() {
        let json = serde_json::to_value(StatusBot {
            bot: "@b".into(),
            canal: "C".into(),
            canal_publico: None,
            administrador: true,
            pode_publicar: false,
        })
        .unwrap();
        assert_eq!(json, json!({"bot": "@b", "canal": "C", "canalPublico": null, "administrador": true, "podePublicar": false}));
    }

    #[test]
    fn rede_antes_de_enviar_e_falha_certa() {
        assert!(!rede_depois_de_enviar(&ureq::Error::HostNotFound));
        assert!(!rede_depois_de_enviar(&ureq::Error::ConnectionFailed));
        assert!(!rede_depois_de_enviar(&ureq::Error::Timeout(ureq::Timeout::Connect)));
        assert!(rede_depois_de_enviar(&ureq::Error::Timeout(ureq::Timeout::RecvResponse)));
        assert!(rede_depois_de_enviar(&ureq::Error::Timeout(ureq::Timeout::Global)));
    }
}
