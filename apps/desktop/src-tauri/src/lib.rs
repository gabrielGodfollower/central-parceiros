use serde::Serialize;

pub mod cofre;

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

/// Sessão do login no Cofre do Windows. A tela só passa a chave e o texto; nada vai para arquivo.
#[tauri::command]
fn cofre_ler(chave: String) -> Result<Option<String>, String> {
    cofre::ler(&cofre::CofreDoSistema, &chave)
}

#[tauri::command]
fn cofre_gravar(chave: String, valor: String) -> Result<(), String> {
    cofre::gravar(&mut cofre::CofreDoSistema, &chave, &valor)
}

#[tauri::command]
fn cofre_apagar(chave: String) -> Result<(), String> {
    cofre::apagar(&mut cofre::CofreDoSistema, &chave)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![info_programa, cofre_ler, cofre_gravar, cofre_apagar])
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
    fn info_vira_json_com_os_nomes_que_a_tela_espera() {
        let json = serde_json::to_value(montar_info()).unwrap();
        assert!(json.get("versao").is_some());
        assert!(json.get("sistema").is_some());
    }
}
