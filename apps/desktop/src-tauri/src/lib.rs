use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::Manager;

pub mod arte;
pub mod cofre;
pub mod lojas;
pub mod pagina;
pub mod telegram;

/// O que a tela mostra no topo: versão do programa e sistema operacional.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct InfoPrograma {
    pub versao: String,
    pub sistema: String,
}

fn nome_do_sistema(os: &str) -> String {
    match os {
        "windows" => "Windows".into(),
        "macos" => "macOS".into(),
        "linux" => "Linux".into(),
        outro => outro.into(),
    }
}

pub fn montar_info() -> InfoPrograma {
    InfoPrograma {
        versao: env!("CARGO_PKG_VERSION").into(),
        sistema: nome_do_sistema(std::env::consts::OS),
    }
}

#[tauri::command]
fn info_programa() -> InfoPrograma {
    montar_info()
}

fn so_sessao(chave: &str) -> Result<(), String> {
    if cofre::chave_de_sessao(chave) {
        Ok(())
    } else {
        Err("chave inválida".into())
    }
}

/// Sessão do login no Cofre do Windows. A tela só passa a chave e o texto; nada vai para arquivo.
#[tauri::command]
fn cofre_ler(chave: String) -> Result<Option<String>, String> {
    so_sessao(&chave)?;
    cofre::ler(&cofre::CofreDoSistema, &chave)
}

#[tauri::command]
fn cofre_gravar(chave: String, valor: String) -> Result<(), String> {
    so_sessao(&chave)?;
    cofre::gravar(&mut cofre::CofreDoSistema, &chave, &valor)
}

#[tauri::command]
fn cofre_apagar(chave: String) -> Result<(), String> {
    so_sessao(&chave)?;
    cofre::apagar(&mut cofre::CofreDoSistema, &chave)
}

/// Senha da API de uma loja (hoje só a Shopee), guardada no Cofre por perfil.
/// A tela grava, apaga e pergunta se existe; ler o valor de volta ela não consegue.
#[tauri::command]
fn segredo_loja_gravar(loja: String, perfil: String, valor: String) -> Result<(), String> {
    let valor = valor.trim();
    if valor.is_empty() || valor.len() > 200 {
        return Err("Senha da API vazia ou grande demais.".into());
    }
    cofre::gravar(&mut cofre::CofreDoSistema, &lojas::nome_segredo(&loja, &perfil)?, valor)
}

#[tauri::command]
fn segredo_loja_existe(loja: String, perfil: String) -> Result<bool, String> {
    Ok(cofre::ler(&cofre::CofreDoSistema, &lojas::nome_segredo(&loja, &perfil)?)?.is_some())
}

#[tauri::command]
fn segredo_loja_apagar(loja: String, perfil: String) -> Result<(), String> {
    cofre::apagar(&mut cofre::CofreDoSistema, &lojas::nome_segredo(&loja, &perfil)?)
}

/// Link curto de afiliado da Shopee pela API oficial. A senha sai do Cofre aqui mesmo e não volta para a tela.
#[tauri::command]
async fn shopee_link_curto(perfil: String, app_id: String, url: String, sub_ids: Vec<String>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let nome = lojas::nome_segredo("shopee", &perfil)?;
        let segredo = cofre::ler(&cofre::CofreDoSistema, &nome)?.ok_or_else(|| {
            "A senha da API da Shopee não está guardada neste computador. Cadastre em Configurações.".to_string()
        })?;
        lojas::pedir_link_curto(app_id.trim(), &segredo, &url, &sub_ids)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Abre um link encurtado de loja (amzn.to, meli.la...) e devolve o endereço da loja.
#[tauri::command]
async fn abrir_link_encurtado(url: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || lojas::abrir_encurtado(&url))
        .await
        .map_err(|e| e.to_string())?
}

/// HTML da página do produto, para "Ler produto" preencher nome, preço e foto.
#[tauri::command]
async fn ler_pagina_produto(url: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || pagina::ler_pagina(&url))
        .await
        .map_err(|e| e.to_string())?
}

/// Foto do produto, crua (sem virar JSON).
#[tauri::command]
async fn baixar_foto_produto(url: String) -> Result<tauri::ipc::Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || pagina::baixar_foto(&url))
        .await
        .map_err(|e| e.to_string())??;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Token do bot do Telegram, guardado no Cofre por perfil. Como a senha da Shopee: a tela grava,
/// pergunta se existe e apaga, mas não lê de volta.
#[tauri::command]
fn telegram_gravar_token(perfil: String, token: String) -> Result<(), String> {
    let token = token.trim();
    if !telegram::token_valido(token) {
        return Err("Esse não parece um token do @BotFather (ex.: 123456789:AA...).".into());
    }
    cofre::gravar(&mut cofre::CofreDoSistema, &telegram::nome_segredo(&perfil)?, token)
}

#[tauri::command]
fn telegram_token_existe(perfil: String) -> Result<bool, String> {
    Ok(cofre::ler(&cofre::CofreDoSistema, &telegram::nome_segredo(&perfil)?)?.is_some())
}

#[tauri::command]
fn telegram_apagar_token(perfil: String) -> Result<(), String> {
    cofre::apagar(&mut cofre::CofreDoSistema, &telegram::nome_segredo(&perfil)?)
}

fn token_do_cofre(perfil: &str) -> Result<String, String> {
    cofre::ler(&cofre::CofreDoSistema, &telegram::nome_segredo(perfil)?)?
        .ok_or_else(|| "O bot do Telegram não está ligado neste computador. Ligue em Canais.".to_string())
}

/// Confere o bot e o canal: devolve o @ normalizado e o que o bot pode fazer lá.
#[tauri::command]
async fn telegram_conferir(perfil: String, canal: String) -> Result<(String, telegram::StatusBot), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let canal = telegram::normalizar_canal(&canal)?;
        let status = telegram::conferir(&token_do_cofre(&perfil)?, &canal)?;
        Ok((canal, status))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Publica a arte no canal. Perfil, canal e legenda vêm em JSON na frente do PNG, no mesmo pedido cru
/// (a legenda tem emoji e quebra de linha, que não cabem num cabeçalho).
#[tauri::command]
async fn telegram_publicar(request: tauri::ipc::Request<'_>) -> Result<telegram::Envio, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("A arte não chegou como PNG.".into());
    };
    let (pedido, png) = telegram::separar_pedido(bytes)?;
    let canal = telegram::normalizar_canal(&pedido.canal)?;
    let png = png.to_vec();
    tauri::async_runtime::spawn_blocking(move || {
        telegram::publicar(&token_do_cofre(&pedido.perfil)?, &canal, &pedido.legenda, &png)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Pasta das artes: Imagens\Vitrine Studio (ou Documentos, se o Windows não tiver a pasta Imagens).
fn pasta_das_artes(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .picture_dir()
        .or_else(|_| app.path().document_dir())
        .map_err(|_| "Não achei a pasta Imagens deste computador.".to_string())?;
    Ok(base.join(arte::PASTA))
}

#[derive(Debug, Serialize)]
struct ArteSalva {
    caminho: String,
    arquivo: String,
}

/// Grava a arte em PNG. O PNG chega cru (sem virar JSON) e o nome vem no cabeçalho "nome".
#[tauri::command]
fn salvar_arte(
    app: tauri::AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<ArteSalva, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("A arte não chegou como PNG.".into());
    };
    let nome = request
        .headers()
        .get("nome")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    let caminho = arte::salvar(&pasta_das_artes(&app)?, nome, bytes)?;
    let arquivo = caminho
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(ArteSalva {
        caminho: caminho.display().to_string(),
        arquivo,
    })
}

/// Abre o Explorador com a arte selecionada. Só aceita arquivos da pasta das artes.
#[tauri::command]
fn mostrar_arte(app: tauri::AppHandle, arquivo: String) -> Result<(), String> {
    if !arte::arquivo_valido(&arquivo) {
        return Err("Nome de arquivo inválido.".into());
    }
    let caminho = pasta_das_artes(&app)?.join(&arquivo);
    if !caminho.is_file() {
        return Err("A arte não está mais na pasta.".into());
    }
    mostrar_na_pasta(&caminho)
}

#[cfg(windows)]
fn mostrar_na_pasta(caminho: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    // O Explorador só entende o caminho entre aspas logo depois de "/select," (caminho do Windows não tem aspas).
    std::process::Command::new("explorer")
        .raw_arg(format!("/select,\"{}\"", caminho.display()))
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Não consegui abrir a pasta: {e}"))
}

#[cfg(not(windows))]
fn mostrar_na_pasta(caminho: &Path) -> Result<(), String> {
    let (programa, alvo) = if cfg!(target_os = "macos") {
        ("open", caminho)
    } else {
        ("xdg-open", caminho.parent().unwrap_or(caminho))
    };
    let mut cmd = std::process::Command::new(programa);
    if cfg!(target_os = "macos") {
        cmd.arg("-R");
    }
    cmd.arg(alvo)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Não consegui abrir a pasta: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            info_programa,
            cofre_ler,
            cofre_gravar,
            cofre_apagar,
            segredo_loja_gravar,
            segredo_loja_existe,
            segredo_loja_apagar,
            shopee_link_curto,
            abrir_link_encurtado,
            ler_pagina_produto,
            baixar_foto_produto,
            salvar_arte,
            mostrar_arte,
            telegram_gravar_token,
            telegram_token_existe,
            telegram_apagar_token,
            telegram_conferir,
            telegram_publicar
        ])
        .run(tauri::generate_context!())
        .expect("erro ao abrir o Central Parceiros");
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn versao_vem_do_cargo() {
        assert_eq!(montar_info().versao, env!("CARGO_PKG_VERSION"));
    }

    #[test]
    fn nomes_de_sistema() {
        assert_eq!(nome_do_sistema("windows"), "Windows");
        assert_eq!(nome_do_sistema("linux"), "Linux");
        assert_eq!(nome_do_sistema("freebsd"), "freebsd");
    }

    #[test]
    fn comandos_do_cofre_so_aceitam_a_sessao() {
        assert!(so_sessao("sb-upngmibhjpbkgdaquamr-auth-token").is_ok());
        assert!(so_sessao("loja-shopee-0b7f3c2e-1a2b-4c3d-8e9f-001122334455").is_err());
    }

    #[test]
    fn info_vira_json_com_os_nomes_que_a_tela_espera() {
        let json = serde_json::to_value(montar_info()).unwrap();
        assert!(json.get("versao").is_some());
        assert!(json.get("sistema").is_some());
    }
}
