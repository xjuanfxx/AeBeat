//! El instalador lleva dentro AeBeat.zxp y AeBeat-C4D.zip, de `dist/` o de la carpeta AEBEAT_PAYLOAD.
//! La version es la del panel (extension/js/app.js).

use std::path::PathBuf;

fn main() {
    let root = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap()).join("..");
    println!("cargo:rerun-if-env-changed=AEBEAT_PAYLOAD");
    let app = root.join("extension/js/app.js");
    println!("cargo:rerun-if-changed={}", app.display());
    let js = std::fs::read_to_string(&app).unwrap();
    let version = js.split("version: '").nth(1).and_then(|s| s.split('\'').next()).expect("app.js has no version");
    println!("cargo:rustc-env=AEBEAT_VERSION={version}");

    let src = std::env::var_os("AEBEAT_PAYLOAD").map(PathBuf::from).unwrap_or_else(|| root.join("dist"));
    let out = PathBuf::from(std::env::var("OUT_DIR").unwrap());
    for f in ["AeBeat.zxp", "AeBeat-C4D.zip"] {
        let p = src.join(f);
        println!("cargo:rerun-if-changed={}", p.display());
        std::fs::copy(&p, out.join(f)).unwrap_or_else(|e| panic!("{}: {e}. Package AeBeat first", p.display()));
    }

    let mut res = winresource::WindowsResource::new();
    let parts: Vec<u64> = version.split('.').map(|n| n.parse().unwrap()).collect();
    let n = parts[0] << 48 | parts[1] << 32 | parts[2] << 16;
    res.set_icon("icon.ico");
    res.set("FileDescription", "AeBeat Setup");
    res.set("ProductName", "AeBeat");
    res.set("CompanyName", "JuanFX");
    res.set("FileVersion", version);
    res.set("ProductVersion", version);
    res.set_version_info(winresource::VersionInfo::FILEVERSION, n);
    res.set_version_info(winresource::VersionInfo::PRODUCTVERSION, n);
    // sin permisos de administrador y nitido en cualquier escala
    res.set_manifest(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges>
    <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
  </requestedPrivileges></security></trustInfo>
  <application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings>
    <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness>
  </windowsSettings></application>
</assembly>"#,
    );
    res.compile().expect("installer resources");
}
