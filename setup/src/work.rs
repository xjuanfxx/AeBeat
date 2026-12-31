//! Lo que hace el instalador en el equipo, sin ventana: buscar los programas, copiar AeBeat y quitarlo.
//!
//! After Effects  %APPDATA%\Adobe\CEP\extensions\com.xjuanfxx.aebeat (el ZXP firmado, tal cual)
//! Cinema 4D      %APPDATA%\Maxon\Maxon Cinema 4D 2026_XXXXXXXX\plugins\AeBeat, en cada version
//!
//! Algunos instaladores de ZXP dejan la extension en la carpeta comun de Adobe. Dos copias chocan, asi que esa
//! se quita, y es lo unico que pide permiso de administrador.

use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use windows::core::{w, PCWSTR};
use windows_registry::CURRENT_USER;

pub const VERSION: &str = env!("AEBEAT_VERSION");
const ZXP: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/AeBeat.zxp"));
const C4D: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/AeBeat-C4D.zip"));
const ID: &str = "com.xjuanfxx.aebeat";
const REHEARSAL: bool = cfg!(feature = "rehearsal");
const UNINSTALL_KEY: &str = if REHEARSAL { r"Software\AeBeatRehearsal" } else { r"Software\Microsoft\Windows\CurrentVersion\Uninstall\AeBeat" };
pub const AE: usize = 0;
pub const C4: usize = 1;

fn env(name: &str) -> Option<PathBuf> {
    std::env::var_os(name).map(PathBuf::from).filter(|p| p.is_absolute())
}
fn appdata() -> PathBuf {
    env("APPDATA").unwrap_or_default()
}
/// La copia del instalador que queda para desinstalar desde la configuracion de Windows.
pub fn home() -> PathBuf {
    env("LOCALAPPDATA").unwrap_or_default().join(r"Programs\AeBeat")
}
fn ae_dir() -> PathBuf {
    appdata().join(r"Adobe\CEP\extensions").join(ID)
}
fn shared_dirs() -> Vec<PathBuf> {
    let roots: Vec<PathBuf> = if REHEARSAL {
        env("AEBEAT_COMMON").into_iter().collect()
    } else {
        use windows::Win32::UI::Shell::*;
        // no salen de las variables de entorno: el proceso con permisos solo puede tocar estas carpetas
        [FOLDERID_ProgramFilesCommonX86, FOLDERID_ProgramFilesCommonX64]
            .iter()
            .filter_map(|id| unsafe {
                let p = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?;
                let s = p.to_string().ok();
                windows::Win32::System::Com::CoTaskMemFree(Some(p.0 as *const _));
                s.map(PathBuf::from)
            })
            .collect()
    };
    roots.into_iter().map(|r| r.join(r"Adobe\CEP\extensions").join(ID)).filter(|p| p.is_dir()).collect()
}

/// `text` entre `a` y `b`, si es un numero de version.
fn version_in(file: &Path, a: &str, b: char) -> Option<String> {
    let s = std::fs::read_to_string(file).ok()?;
    let v = s.split_once(a)?.1.split(b).next()?;
    (v.len() < 16 && v.split('.').count() == 3 && v.split('.').all(|n| n.parse::<u16>().is_ok())).then(|| v.to_string())
}
fn ae_version(dir: &Path) -> Option<String> {
    dir.is_dir().then(|| version_in(&dir.join(r"CSXS\manifest.xml"), "ExtensionBundleVersion=\"", '"').unwrap_or_else(|| "?".into()))
}
fn c4d_version(dir: &Path) -> Option<String> {
    dir.is_dir().then(|| version_in(&dir.join(r"panel\js\app.js"), "version: '", '\'').unwrap_or_else(|| "?".into()))
}
fn names(dir: &Path) -> Vec<String> {
    std::fs::read_dir(dir).map(|d| d.flatten().filter(|e| e.path().is_dir()).filter_map(|e| e.file_name().into_string().ok()).collect()).unwrap_or_default()
}
fn year(s: &str) -> Option<u32> {
    (s.len() == 4).then(|| s.parse().ok()).flatten()
}

/// Un programa donde va AeBeat.
#[derive(Clone, Default, Debug)]
pub struct App {
    /// los años que se encontraron, en orden
    pub years: Vec<u32>,
    /// lo que ya hay instalado
    pub version: Option<String>,
    /// esta el programa, pero todavia no tiene donde poner el plugin
    pub unopened: bool,
}

/// Las carpetas de preferencias de Cinema 4D 2026 o posterior: «Maxon Cinema 4D 2026_1A2B3C4D».
fn c4d_prefs() -> Vec<(u32, PathBuf)> {
    let base = appdata().join("Maxon");
    let mut v: Vec<_> = names(&base)
        .into_iter()
        .filter_map(|n| {
            let (y, id) = n.strip_prefix("Maxon Cinema 4D ")?.split_once('_')?;
            let y = year(y).filter(|y| *y >= 2026)?;
            (id.len() == 8 && id.bytes().all(|b| b.is_ascii_hexdigit())).then(|| (y, base.join(&n)))
        })
        .collect();
    v.sort();
    v
}

pub fn find() -> [App; 2] {
    let programs = env(if REHEARSAL { "AEBEAT_PROGRAMS" } else { "ProgramFiles" }).unwrap_or_default();
    let mut ae: Vec<u32> = names(&programs.join("Adobe")).iter().filter_map(|n| year(n.strip_prefix("Adobe After Effects ")?)).collect();
    if !REHEARSAL {
        // instalado en otro disco
        if let Ok(k) = windows_registry::LOCAL_MACHINE.open(r"SOFTWARE\Adobe\After Effects") {
            for n in k.keys().into_iter().flatten() {
                let path = k.open(&n).and_then(|v| v.get_string("InstallPath")).unwrap_or_default();
                if let (Some(v), true) = (n.split('.').next().and_then(|v| v.parse::<u32>().ok()), Path::new(&path).join("AfterFX.exe").is_file()) {
                    ae.push(if v > 2000 { v } else { 2000 + v });
                }
            }
        }
    }
    ae.retain(|y| (2024..2100).contains(y));
    ae.sort();
    ae.dedup();
    let version = shared_dirs().iter().map(|d| d.as_path()).chain([ae_dir().as_path()]).filter_map(ae_version).last();
    let ae = App { years: ae, version, unopened: false };

    let prefs = c4d_prefs();
    let mut years: Vec<u32> = prefs.iter().map(|p| p.0).collect();
    years.dedup();
    let version = prefs.iter().filter_map(|p| c4d_version(&p.1.join(r"plugins\AeBeat"))).next();
    let mut c4 = App { years, version, unopened: false };
    if c4.years.is_empty() {
        c4.years = names(&programs).iter().filter_map(|n| year(n.strip_prefix("Maxon Cinema 4D ")?)).filter(|y| *y >= 2026).collect();
        c4.years.sort();
        c4.unopened = !c4.years.is_empty();
    }
    [ae, c4]
}

pub type Report = Box<dyn Fn(f32, &str) + Send>;

fn unzip(data: &[u8], strip: &str, to: &Path) -> Result<(), String> {
    let bad = |e: &dyn std::fmt::Display| format!("AeBeat's files couldn't be copied: {e}");
    let mut z = zip::ZipArchive::new(Cursor::new(data)).map_err(|e| bad(&e))?;
    for i in 0..z.len() {
        let mut f = z.by_index(i).map_err(|e| bad(&e))?;
        let name = f.enclosed_name().ok_or_else(|| bad(&"unsafe path"))?;
        let name = name.strip_prefix(strip).map_err(|e| bad(&e))?.to_path_buf();
        if f.is_dir() || name.as_os_str().is_empty() {
            continue;
        }
        let out = to.join(name);
        std::fs::create_dir_all(out.parent().unwrap()).map_err(|e| bad(&e))?;
        let mut b = Vec::with_capacity(f.size() as usize);
        f.read_to_end(&mut b).map_err(|e| bad(&e))?;
        std::fs::write(&out, b).map_err(|e| bad(&e))?;
    }
    Ok(())
}
fn remove(dir: &Path) -> std::io::Result<()> {
    match std::fs::remove_dir_all(dir) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        r => r,
    }
}

/// Una carpeta nueva lista al lado de su destino. Se cambia de golpe, y si algo falla vuelve la de antes.
struct Swap {
    new: PathBuf,
    old: PathBuf,
    dst: PathBuf,
}
impl Swap {
    fn prepare(data: &[u8], strip: &str, stage: &Path, dst: PathBuf) -> Result<Swap, String> {
        let s = Swap { new: stage.join(".aebeat-new"), old: stage.join(".aebeat-old"), dst };
        // si un cambio anterior se corto a la mitad, se recupera lo que habia
        if s.old.is_dir() && !s.dst.exists() {
            let _ = std::fs::rename(&s.old, &s.dst);
        }
        remove(&s.new).and_then(|_| remove(&s.old)).map_err(|e| format!("{} couldn't be cleaned: {e}", stage.display()))?;
        if let Err(e) = unzip(data, strip, &s.new) {
            let _ = remove(&s.new);
            return Err(e);
        }
        Ok(s)
    }
    fn commit(self, app: &str) -> Result<(), String> {
        let busy = |e: std::io::Error| match e.raw_os_error() {
            Some(5) | Some(32) => format!("{app} is using AeBeat's files. Close it and try again."),
            _ => format!("AeBeat couldn't be put in {app}: {e}"),
        };
        let r = (|| {
            std::fs::create_dir_all(self.dst.parent().unwrap())?;
            if self.dst.exists() {
                std::fs::rename(&self.dst, &self.old)?;
            }
            std::fs::rename(&self.new, &self.dst).inspect_err(|_| {
                let _ = std::fs::rename(&self.old, &self.dst);
            })
        })();
        let _ = remove(&self.new);
        if self.dst.exists() {
            let _ = remove(&self.old);
        }
        r.map_err(busy)
    }
}

pub fn install(pick: [bool; 2], report: &Report) -> Result<(), String> {
    report(0.1, "Preparing the files");
    let mut ready = vec![];
    if pick[AE] {
        let dst = ae_dir();
        ready.push((Swap::prepare(ZXP, "", dst.parent().unwrap().parent().unwrap(), dst.clone())?, "After Effects"));
    }
    if pick[C4] {
        for (_, p) in c4d_prefs() {
            ready.push((Swap::prepare(C4D, "AeBeat", &p, p.join(r"plugins\AeBeat"))?, "Cinema 4D"));
        }
    }
    if pick[AE] && !shared_dirs().is_empty() {
        report(0.3, "Replacing the copy in Adobe's shared folder");
        if let Err(e) = remove_shared() {
            ready.iter().for_each(|(s, _)| {
                let _ = remove(&s.new);
            });
            return Err(e);
        }
    }
    let n = ready.len() as f32;
    for (i, (s, app)) in ready.into_iter().enumerate() {
        report(0.4 + 0.4 * i as f32 / n, &format!("Installing in {app}"));
        s.commit(app)?;
    }
    report(0.9, "Registering AeBeat in Windows");
    register();
    Ok(())
}

pub fn uninstall(pick: [bool; 2], report: &Report) -> Result<(), String> {
    let busy = |app: &str, e: std::io::Error| match e.raw_os_error() {
        Some(5) | Some(32) => format!("{app} is using AeBeat's files. Close it and try again."),
        _ => format!("AeBeat couldn't be removed from {app}: {e}"),
    };
    if pick[AE] {
        report(0.2, "Removing it from After Effects");
        if !shared_dirs().is_empty() {
            remove_shared()?;
        }
        remove(&ae_dir()).map_err(|e| busy("After Effects", e))?;
    }
    if pick[C4] {
        report(0.6, "Removing it from Cinema 4D");
        for (_, p) in c4d_prefs() {
            remove(&p.join(r"plugins\AeBeat")).map_err(|e| busy("Cinema 4D", e))?;
        }
    }
    if find().iter().all(|a| a.version.is_none()) {
        report(0.9, "Cleaning up");
        let _ = CURRENT_USER.remove_tree(UNINSTALL_KEY);
    }
    Ok(())
}
/// Si ya no queda AeBeat en ningun programa.
pub fn gone() -> bool {
    find().iter().all(|a| a.version.is_none())
}

fn register() {
    let me = home().join("AeBeat-Setup.exe");
    let copied = std::env::current_exe().is_ok_and(|exe| exe == me || (std::fs::create_dir_all(home()).is_ok() && std::fs::copy(&exe, &me).is_ok()));
    // el instalador que baja el panel vive en una carpeta temporal: sin la copia no habria como desinstalar
    if !copied {
        return;
    }
    let _ = (|| {
        let k = CURRENT_USER.create(UNINSTALL_KEY)?;
        for (n, v) in [("DisplayName", "AeBeat"), ("DisplayVersion", VERSION), ("Publisher", "JuanFX"), ("URLInfoAbout", "https://github.com/xjuanfxx/AeBeat")] {
            k.set_string(n, v)?;
        }
        k.set_string("DisplayIcon", me.display().to_string())?;
        k.set_string("UninstallString", format!("\"{}\" --uninstall", me.display()))?;
        k.set_u32("NoModify", 1)?;
        k.set_u32("NoRepair", 1)?;
        k.set_u32("EstimatedSize", ((ZXP.len() + C4D.len()) / 1024) as u32)
    })();
}

/// Quita la extension de la carpeta comun. Windows pide permiso y lo hace otra copia de este programa.
fn remove_shared() -> Result<(), String> {
    if REHEARSAL {
        return if std::env::var_os("AEBEAT_DENY").is_some() { Err(DENIED.into()) } else { remove_shared_now().then_some(()).ok_or_else(|| IN_USE.into()) };
    }
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::*;
    use windows::Win32::UI::Shell::*;
    let exe: Vec<u16> = std::env::current_exe().map_err(|e| e.to_string())?.as_os_str().encode_wide().chain([0]).collect();
    let mut i = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS,
        lpVerb: w!("runas"),
        lpFile: PCWSTR(exe.as_ptr()),
        lpParameters: w!("--remove-shared"),
        ..Default::default()
    };
    unsafe {
        ShellExecuteExW(&mut i).map_err(|_| DENIED.to_string())?;
        WaitForSingleObject(i.hProcess, INFINITE);
        let mut code = 1;
        let _ = GetExitCodeProcess(i.hProcess, &mut code);
        let _ = CloseHandle(i.hProcess);
        if code == 0 { Ok(()) } else { Err(IN_USE.into()) }
    }
}
use std::os::windows::ffi::OsStrExt;
const DENIED: &str = "An older copy of AeBeat is in Adobe's shared folder, and removing it needs your permission. Nothing was changed.";
const IN_USE: &str = "The older copy of AeBeat couldn't be removed. Close After Effects and try again.";

pub fn remove_shared_now() -> bool {
    shared_dirs().iter().all(|d| remove(d).is_ok())
}

/// El desinstalador no puede borrarse a si mismo: lo hace un cmd oculto al cerrarse.
pub fn delete_home_after_exit() {
    use std::os::windows::process::CommandExt;
    let dir = home();
    if dir.is_dir() {
        let _ = std::process::Command::new("cmd").raw_arg(format!("/d /c ping 127.0.0.1 -n 3 > nul & rmdir /s /q \"{}\"", dir.display())).creation_flags(0x0800_0000).current_dir(std::env::temp_dir()).spawn();
    }
}
