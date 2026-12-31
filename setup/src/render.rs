//! Solo en el ensayo: `--render CARPETA` guarda una imagen de cada pantalla y `--work install|uninstall ae c4d`
//! hace el trabajo sin ventana.

use crate::audio::Song;
use crate::scene::{Act, Mode, Phase, Scene, ECHO, SIZE};
use crate::work::{self, App, VERSION};
use windows::core::{Interface, Result, HSTRING};
use windows::Win32::Foundation::GENERIC_WRITE;
use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM;
use windows::Win32::Graphics::Imaging::*;
use windows::Win32::System::Com::*;

fn save(s: &mut Scene, file: &str) -> Result<()> {
    const K: f32 = 1.5;
    let (w, h) = SIZE;
    unsafe {
        let wic: IWICImagingFactory = CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER)?;
        let bmp = wic.CreateBitmap((w * K) as u32, (h * K) as u32, &GUID_WICPixelFormat32bppPBGRA, WICBitmapCacheOnLoad)?;
        let props = D2D1_RENDER_TARGET_PROPERTIES {
            pixelFormat: D2D1_PIXEL_FORMAT { format: DXGI_FORMAT_B8G8R8A8_UNORM, alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED },
            dpiX: 96.0 * K,
            dpiY: 96.0 * K,
            ..Default::default()
        };
        let rt = s.d2d().CreateWicBitmapRenderTarget(&bmp, &props)?;
        rt.BeginDraw();
        s.paint(&rt.cast()?)?;
        rt.EndDraw(None, None)?;
        let stream = wic.CreateStream()?;
        stream.InitializeFromFilename(&HSTRING::from(file), GENERIC_WRITE.0)?;
        let enc = wic.CreateEncoder(&GUID_ContainerFormatPng, std::ptr::null())?;
        enc.Initialize(&stream, WICBitmapEncoderNoCache)?;
        let mut frame = None;
        enc.CreateNewFrame(&mut frame, std::ptr::null_mut())?;
        let frame = frame.unwrap();
        frame.Initialize(None)?;
        frame.WriteSource(&bmp, std::ptr::null())?;
        frame.Commit()?;
        enc.Commit()
    }
}

fn run(s: &mut Scene, secs: f32) {
    for _ in 0..(secs * 60.0) as u32 {
        s.tick(1.0 / 60.0);
    }
}

pub fn all(dir: &str) -> Result<()> {
    let _ = std::fs::create_dir_all(dir);
    let shot = |s: &mut Scene, name: &str| save(s, &format!("{dir}/{name}.png"));
    let app = |years: &[u32], version: Option<&str>| App { years: years.into(), version: version.map(String::from), unopened: false };
    let new = |mode, apps| {
        let mut s = Scene::new(mode)?;
        s.pretend(apps);
        run(&mut s, 1.6);
        Ok::<_, windows::core::Error>(s)
    };
    let mut s = Scene::new(Mode::Install)?;
    s.pretend([app(&[2024, 2026, 2027], None), app(&[2026, 2027], None)]);
    run(&mut s, 0.45);
    shot(&mut s, "00-opening")?;
    run(&mut s, 1.0);
    s.sound = Some(false);
    run(&mut s, 0.1);
    shot(&mut s, "01-home")?;
    s.focus = Some(Act::Pick(1));
    s.toggle(1);
    run(&mut s, 0.6);
    shot(&mut s, "02-one")?;
    s.toggle(1);
    s.start();
    s.report(0.6, "Installing in After Effects", None);
    run(&mut s, 0.9);
    shot(&mut s, "03-working")?;
    s.report(1.0, "", Some(Ok(())));
    while s.phase == Phase::Working {
        run(&mut s, 0.05);
    }
    run(&mut s, 0.45);
    assert_eq!(s.phase, Phase::Done);
    shot(&mut s, "04-done")?;

    let mut s = new(Mode::Install, [app(&[2024], Some("0.2.2")), App { unopened: true, ..app(&[2026], None) }])?;
    s.hover(Some(Act::Main));
    run(&mut s, 0.6);
    shot(&mut s, "05-update")?;
    s.start();
    s.report(0.5, "Replacing the copy in Adobe's shared folder", None);
    run(&mut s, 0.7);
    s.report(0.5, "", Some(Err("An older copy of AeBeat is in Adobe's shared folder, and removing it needs your permission. Nothing was changed.".into())));
    run(&mut s, 0.5);
    assert_eq!(s.phase, Phase::Failed);
    shot(&mut s, "06-failed")?;

    let mut s = new(Mode::Install, [app(&[], None), app(&[], None)])?;
    shot(&mut s, "07-nothing")?;

    let mut s = new(Mode::Uninstall, [app(&[2024, 2026], Some(VERSION)), app(&[2027], Some(VERSION))])?;
    shot(&mut s, "08-remove")?;
    s.start();
    s.report(0.6, "Removing it from Cinema 4D", None);
    run(&mut s, 0.8);
    shot(&mut s, "09-removing")?;
    s.report(1.0, "", Some(Ok(())));
    run(&mut s, 4.0);
    assert_eq!(s.phase, Phase::Done);
    shot(&mut s, "10-removed")
}

pub fn work(args: &[String]) -> Result<()> {
    let pick = ["ae", "c4d"].map(|n| args.iter().any(|a| a == n));
    let report: work::Report = Box::new(|_, _| {});
    let r = match args[0].as_str() {
        "install" => work::install(pick, &report),
        "uninstall" => work::uninstall(pick, &report),
        _ => Ok(()),
    };
    let out = format!("{r:?}\n{:?}\n", work::find());
    let _ = std::fs::write(std::env::var_os("AEBEAT_OUT").unwrap(), out);
    Ok(())
}

/// `--film CARPETA`: un fotograma cada 1/30 s de una instalacion en los dos programas.
pub fn film(dir: &str) -> Result<()> {
    let _ = std::fs::create_dir_all(dir);
    let mut s = Scene::new(Mode::Install)?;
    let app = |years: &[u32]| App { years: years.into(), version: None, unopened: false };
    s.pretend([app(&[2024, 2026, 2027]), app(&[2026, 2027])]);
    let song = Song::load().unwrap();
    std::fs::write(format!("{dir}/song.s16"), song.pcm.iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>()).unwrap();
    s.sound = Some(true);
    for f in 0..270 {
        for (i, e) in s.echo.iter_mut().enumerate() {
            *e = song.level(f as f32 / 30.0 - i as f32 * ECHO);
        }
        match f {
            60 => drop(s.hover(Some(Act::Pick(1)))),
            68 | 88 => s.toggle(1),
            100 => drop(s.hover(Some(Act::Main))),
            118 => {
                s.start();
                s.hover(None);
                s.report(0.4, "Installing in After Effects", None);
            }
            150 => s.report(0.8, "Installing in Cinema 4D", Some(Ok(()))),
            _ => {}
        }
        run(&mut s, 1.0 / 30.0);
        save(&mut s, &format!("{dir}/{f:03}.png"))?;
    }
    Ok(())
}
