//! Arte da oferta salva em PNG na pasta Imagens\Vitrine Studio.
//! A tela manda só o nome (letras, números e hífen) e os bytes do PNG: o caminho é sempre montado aqui,
//! então a tela não consegue gravar nem abrir nada fora dessa pasta.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

/// Pasta dentro de Imagens.
pub const PASTA: &str = "Vitrine Studio";
/// Uma arte 1080×1920 fica perto de 2 MB com foto; 25 MB é folga sem deixar gravar qualquer coisa.
pub const TAMANHO_MAXIMO: usize = 25 * 1024 * 1024;
const ASSINATURA_PNG: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];

/// "fone-bluetooth-xt-500-story": só minúsculas, números e hífen, sem hífen nas pontas.
pub fn nome_valido(nome: &str) -> bool {
    (1..=90).contains(&nome.len())
        && nome
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !nome.starts_with('-')
        && !nome.ends_with('-')
}

/// Nome do arquivo de uma arte já salva (o que a tela recebe de volta e pode pedir para mostrar na pasta).
pub fn arquivo_valido(arquivo: &str) -> bool {
    arquivo.strip_suffix(".png").is_some_and(nome_valido)
}

pub fn eh_png(bytes: &[u8]) -> bool {
    bytes.len() > ASSINATURA_PNG.len()
        && bytes.len() <= TAMANHO_MAXIMO
        && bytes.starts_with(&ASSINATURA_PNG)
}

/// Não apaga arte antiga: se o nome já existe, vira "nome-2.png", "nome-3.png"...
fn escolher_arquivo(pasta: &Path, nome: &str) -> Result<PathBuf, String> {
    let primeiro = pasta.join(format!("{nome}.png"));
    if !primeiro.exists() {
        return Ok(primeiro);
    }
    (2..1000)
        .map(|n| pasta.join(format!("{nome}-{n}.png")))
        .find(|p| !p.exists())
        .ok_or_else(|| "Já existem artes demais com esse nome. Apague algumas da pasta.".into())
}

/// Grava a arte em `pasta` (criada se faltar) e devolve o caminho completo.
pub fn salvar(pasta: &Path, nome: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    if !nome_valido(nome) {
        return Err("Nome de arquivo inválido.".into());
    }
    if !eh_png(bytes) {
        return Err("A arte não chegou como PNG.".into());
    }
    fs::create_dir_all(pasta)
        .map_err(|e| format!("Não consegui criar a pasta {}: {e}", pasta.display()))?;
    // Dois cliques seguidos podem escolher o mesmo nome: create_new não sobrescreve, tenta o próximo.
    for _ in 0..5 {
        let caminho = escolher_arquivo(pasta, nome)?;
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&caminho)
        {
            Ok(mut f) => {
                f.write_all(bytes)
                    .map_err(|e| format!("Não consegui gravar a arte: {e}"))?;
                return Ok(caminho);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(format!("Não consegui gravar a arte: {e}")),
        }
    }
    Err("Não consegui escolher um nome livre para a arte. Tente de novo.".into())
}

#[cfg(test)]
mod testes {
    use super::*;

    fn png_de_mentira() -> Vec<u8> {
        let mut v = ASSINATURA_PNG.to_vec();
        v.extend_from_slice(b"resto do arquivo");
        v
    }

    fn pasta_temporaria(rotulo: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("vitrine-arte-{rotulo}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&p);
        p
    }

    #[test]
    fn nomes_aceitos_e_recusados() {
        assert!(nome_valido("fone-bluetooth-xt-500-story"));
        assert!(nome_valido("oferta"));
        for ruim in [
            "",
            "-a",
            "a-",
            "Fone",
            "a b",
            "../a",
            "a/b",
            "a\\b",
            "a.png",
            "ção",
            &"a".repeat(91),
        ] {
            assert!(!nome_valido(ruim), "{ruim:?} deveria ser recusado");
        }
        assert!(arquivo_valido("oferta-story-2.png"));
        assert!(!arquivo_valido("oferta-story"));
        assert!(!arquivo_valido("../oferta.png"));
    }

    #[test]
    fn so_aceita_png() {
        assert!(eh_png(&png_de_mentira()));
        assert!(!eh_png(b"GIF89a......"));
        assert!(!eh_png(&ASSINATURA_PNG));
        let mut grande = png_de_mentira();
        grande.resize(TAMANHO_MAXIMO + 1, 0);
        assert!(!eh_png(&grande));
    }

    #[test]
    fn salva_sem_sobrescrever() {
        let pasta = pasta_temporaria("salvar");
        let png = png_de_mentira();
        let a = salvar(&pasta, "fone-story", &png).unwrap();
        let b = salvar(&pasta, "fone-story", &png).unwrap();
        let c = salvar(&pasta, "fone-story", &png).unwrap();
        assert_eq!(a.file_name().unwrap(), "fone-story.png");
        assert_eq!(b.file_name().unwrap(), "fone-story-2.png");
        assert_eq!(c.file_name().unwrap(), "fone-story-3.png");
        assert_eq!(fs::read(&a).unwrap(), png);
        assert!(a.starts_with(&pasta));
        fs::remove_dir_all(&pasta).unwrap();
    }

    #[test]
    fn recusa_nome_ou_conteudo_ruim_sem_criar_arquivo() {
        let pasta = pasta_temporaria("recusa");
        assert!(salvar(&pasta, "../fora", &png_de_mentira()).is_err());
        assert!(salvar(&pasta, "fone", b"nao e png").is_err());
        assert!(!pasta.exists());
    }
}
