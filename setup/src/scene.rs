//! La escena: una onda que no para de sonar y una tarjeta por programa. Al instalar, el cabezal recorre la onda y cada
//! marcador cae dentro de la tarjeta donde se instala; al quitar, vuelve hacia atras y los marcadores se sueltan.

use crate::gfx::*;
use crate::work::{self, App, Report, AE, C4, VERSION};
use std::sync::{Arc, Mutex};
use windows::core::Result;
use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows_numerics::Matrix3x2;

pub const SIZE: (f32, f32) = (640.0, 580.0);
const PAD: f32 = 36.0;
const BASE: Rgb = Rgb::hex(0x11111b);
const WELL: Rgb = Rgb::hex(0x0b0b12);
const LANE: Rgb = Rgb::hex(0x12121c);
const RAISE: Rgb = Rgb::hex(0x232334);
const LINE: Rgb = Rgb::hex(0x34354a);
const TEXT: Rgb = Rgb::hex(0xcdd6f4);
const SOFT: Rgb = Rgb::hex(0xa6adc8);
const ACCENT: Rgb = Rgb::hex(0x7a80c2);
const LIGHT: Rgb = Rgb::hex(0xb1aeff);
const HIT: Rgb = Rgb::hex(0xfab387);
const SNARE: Rgb = Rgb::hex(0x89dceb);
const RED: Rgb = Rgb::hex(0xf38ba8);
const WHITE: Rgb = Rgb(1.0, 1.0, 1.0);

const NAMES: [&str; 2] = ["After Effects", "Cinema 4D"];

/// Los golpes de la onda: donde estan (en barras) y si son un snare.
const BEATS: &[(usize, bool)] = &[(4, false), (16, false), (28, true), (40, false), (48, false), (58, true), (70, false), (78, false), (88, true), (100, false), (110, false), (118, true), (130, false)];
const BARS: usize = 142;
/// lo que tarda el cabezal en cruzar la onda, como minimo
const SWEEP: f32 = 2.2;
/// lo que tarda un marcador en caer
const FALL: f32 = 0.5;
/// cada cuanto vuelve a sonar la onda en reposo
const LOOP: f32 = 4.4;
/// segundos entre cada valor de `echo`
pub const ECHO: f32 = 0.014;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Mode {
    Install,
    Uninstall,
}
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Phase {
    Home,
    Working,
    Done,
    Failed,
}
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Act {
    Pick(usize),
    Switch,
    Sound,
    Main,
    GitHub,
    Minimize,
    Close,
}

/// Un marcador en el aire: hacia una tarjeta, o suelto.
struct Fly {
    beat: usize,
    to: Option<usize>,
    age: f32,
}

#[derive(Default)]
struct Progress {
    done: f32,
    status: String,
    result: Option<std::result::Result<(), String>>,
}

struct Fonts {
    word: Font,
    head: Font,
    button: Font,
    body: Font,
    wrap: Font,
    small: Font,
}

pub struct Scene {
    g: Gfx,
    f: Fonts,
    pub mode: Mode,
    pub phase: Phase,
    pub apps: [App; 2],
    pick: [bool; 2],
    status: String,
    progress: Arc<Mutex<Progress>>,
    pub motion: bool,
    /// donde va el cabezal, 0-1
    head: f32,
    swell: f32,
    /// las casillas, 0-1
    ticks: [f32; 2],
    hot: Option<Act>,
    /// lo que se esta pulsando
    pub down: Option<Act>,
    pub focus: Option<Act>,
    /// la ventana esta delante; si no, la onda descansa
    pub awake: bool,
    /// si suena la musica; `None` si no se puede
    pub sound: Option<bool>,
    /// los golpes de la musica, del mas nuevo al mas viejo
    pub echo: [f32; 20],
    /// cuanto manda la musica en el dibujo
    dance: f32,
    clock: f32,
    /// 1 cuando la onda suena sola, 0 mientras se trabaja
    idle: f32,
    press: f32,
    /// por tarjeta: raton encima, golpe de un marcador y giro del icono
    lift: [f32; 2],
    bump: [f32; 2],
    spin: [f32; 2],
    flies: Vec<Fly>,
    /// cuando termino, bien o mal
    ended: f32,
}

fn unit(v: f32) -> f32 {
    v.clamp(0.0, 1.0)
}
fn ease(k: f32) -> f32 {
    1.0 - (1.0 - unit(k)).powi(3)
}
/// Llega, se pasa un poco y vuelve.
fn spring(k: f32) -> f32 {
    let k = unit(k) - 1.0;
    1.0 + 2.7 * k * k * k + 1.7 * k * k
}

fn height(i: usize) -> (f32, usize) {
    let k = BEATS.iter().rposition(|b| b.0 <= i);
    let Some(k) = k else { return (0.06 + 0.03 * (i % 3) as f32, usize::MAX) };
    let (d, snare) = ((i - BEATS[k].0) as f32, BEATS[k].1);
    let grit = 0.86 + 0.14 * ((i * 7919 % 13) as f32 / 13.0);
    (if snare { 0.74 * (-d * 0.42).exp() + 0.06 } else { 0.95 * (-d * 0.17).exp() + 0.05 } * grit, k)
}

impl Scene {
    pub fn new(mode: Mode) -> Result<Scene> {
        let g = Gfx::new()?;
        let f = Fonts {
            word: g.font("Archivo Expanded", 800, 46.0, false)?,
            head: g.font("Archivo Expanded", 800, 16.0, false)?,
            button: g.font("Archivo Expanded", 800, 13.0, false)?,
            body: g.font("Plus Jakarta Sans", 400, 13.5, false)?,
            wrap: g.font("Plus Jakarta Sans", 400, 13.5, true)?,
            small: g.font("Plus Jakarta Sans", 400, 12.5, false)?,
        };
        let mut s = Scene { g, f, mode, phase: Phase::Home, apps: work::find(), pick: [false; 2], status: String::new(), progress: Default::default(), motion: true, head: 0.0, swell: 0.0, ticks: [0.0; 2], hot: None, down: None, focus: None, awake: true, sound: None, echo: [0.0; 20], dance: 0.0, clock: 0.0, idle: 1.0, press: 0.0, lift: [0.0; 2], bump: [0.0; 2], spin: [0.6, 0.6], flies: vec![], ended: 0.0 };
        s.enter(mode);
        s.ticks = s.pick.map(|p| p as u8 as f32);
        s.head = s.rest();
        Ok(s)
    }
    /// Pasa a instalar o a quitar, con lo que se puede elegir ya marcado.
    fn enter(&mut self, mode: Mode) {
        self.mode = mode;
        self.pick = [self.can(AE), self.can(C4)];
    }
    /// Al actualizar desde el panel, solo los programas que ya lo tienen.
    pub fn only_installed(&mut self) {
        if self.apps.iter().any(|a| a.version.is_some()) {
            self.pick = [AE, C4].map(|i| self.can(i) && self.apps[i].version.is_some());
            self.ticks = self.pick.map(|p| p as u8 as f32);
        }
    }
    #[cfg(feature = "rehearsal")]
    pub fn pretend(&mut self, apps: [App; 2]) {
        self.apps = apps;
        self.enter(self.mode);
        self.ticks = self.pick.map(|p| p as u8 as f32);
    }
    #[cfg(feature = "rehearsal")]
    pub fn report(&mut self, done: f32, status: &str, result: Option<std::result::Result<(), String>>) {
        *self.progress.lock().unwrap() = Progress { done, status: status.into(), result };
    }
    pub fn d2d(&self) -> &ID2D1Factory {
        &self.g.d2d
    }
    fn can(&self, i: usize) -> bool {
        let a = &self.apps[i];
        match self.mode {
            Mode::Install => !a.years.is_empty() && !a.unopened,
            Mode::Uninstall => a.version.is_some(),
        }
    }
    /// Donde descansa el cabezal: al quitar, la onda empieza llena.
    fn rest(&self) -> f32 {
        if self.mode == Mode::Uninstall { 1.0 } else { 0.0 }
    }

    // ---- lo que pasa

    pub fn begin(&mut self) {
        if !self.start() {
            return;
        }
        let (pick, un, out) = (self.pick, self.mode == Mode::Uninstall, self.progress.clone());
        std::thread::spawn(move || {
            unsafe {
                let _ = windows::Win32::System::Com::CoInitializeEx(None, windows::Win32::System::Com::COINIT_APARTMENTTHREADED);
            }
            let p = out.clone();
            let report: Report = Box::new(move |done, status| {
                let mut p = p.lock().unwrap();
                (p.done, p.status) = (done, status.to_string());
            });
            let r = if un { work::uninstall(pick, &report) } else { work::install(pick, &report) };
            out.lock().unwrap().result = Some(r);
        });
    }
    /// La parte de `begin` que solo es escena.
    pub fn start(&mut self) -> bool {
        if !matches!(self.phase, Phase::Home | Phase::Failed) || !self.pick.contains(&true) {
            return false;
        }
        *self.progress.lock().unwrap() = Default::default();
        self.phase = Phase::Working;
        self.status.clear();
        self.head = self.rest();
        self.flies.clear();
        self.focus = None;
        true
    }
    pub fn toggle(&mut self, i: usize) {
        if self.can(i) {
            self.pick[i] = !self.pick[i];
        }
    }
    pub fn switch(&mut self) {
        self.phase = Phase::Home;
        self.focus = None;
        self.enter(if self.mode == Mode::Install { Mode::Uninstall } else { Mode::Install });
    }

    fn goal(&self) -> f32 {
        match self.phase {
            Phase::Home => self.rest(),
            Phase::Done => 1.0 - self.rest(),
            Phase::Failed => self.head,
            Phase::Working => {
                let p = self.progress.lock().unwrap();
                let k = if matches!(p.result, Some(Ok(_))) { 1.0 } else { 0.9 * p.done };
                (self.rest() - k).abs()
            }
        }
    }
    /// El reloj de los adornos. Sin animaciones en Windows, todo esta ya en su sitio.
    fn time(&self) -> f32 {
        if self.motion { self.clock } else { 100.0 }
    }
    /// Que tarjetas estan encendidas: las que se quitaron se apagan al final.
    fn shown(&self) -> [f32; 2] {
        let off = self.phase == Phase::Done && self.mode == Mode::Uninstall;
        self.pick.map(|p| (p && !off) as u8 as f32)
    }
    fn swell_goal(&self) -> f32 {
        if self.hot == Some(Act::Main) && self.phase == Phase::Home { 1.0 } else { 0.0 }
    }
    pub fn animating(&self) -> bool {
        (self.motion && self.awake) || self.phase == Phase::Working || !self.flies.is_empty() || self.head != self.goal() || self.swell != self.swell_goal() || self.ticks != self.shown()
    }
    pub fn tick(&mut self, dt: f32) {
        self.clock += dt;
        let glide = |v: &mut f32, to: f32, speed: f32| {
            *v += (to - *v) * if self.motion { 1.0 - (-dt * speed).exp() } else { 1.0 };
            if (to - *v).abs() < 0.004 {
                *v = to;
            }
        };
        let (goal, swell, shown) = (self.goal(), self.swell_goal(), self.shown());
        let (mut s, mut t) = (self.swell, self.ticks);
        glide(&mut s, swell, 14.0);
        (0..2).for_each(|i| glide(&mut t[i], shown[i], 18.0));
        (self.swell, self.ticks) = (s, t);
        let mut dance = self.dance;
        glide(&mut dance, if self.sound == Some(true) { 1.0 } else { 0.0 }, 8.0);
        let (mut idle, mut press, mut lift, mut bump) = (self.idle, self.press, self.lift, self.bump);
        glide(&mut idle, if self.phase == Phase::Working || self.phase == Phase::Failed { 0.0 } else { 1.0 }, 5.0);
        glide(&mut press, if self.down == Some(Act::Main) { 1.0 } else { 0.0 }, 30.0);
        for i in 0..2 {
            glide(&mut lift[i], if self.hot == Some(Act::Pick(i)) { 1.0 } else { 0.0 }, 14.0);
            glide(&mut bump[i], 0.0, 7.0);
            if self.motion {
                self.spin[i] += dt * (0.7 + 2.4 * lift[i] + 7.0 * bump[i]) * t[i].max(lift[i]);
            }
        }
        (self.idle, self.press, self.lift, self.bump) = (idle, press, lift, bump);
        self.dance = dance;
        for f in &mut self.flies {
            f.age += dt;
            if let Some(i) = f.to.filter(|_| f.age >= FALL) {
                self.bump[i] = 1.0;
            }
        }
        self.flies.retain(|f| f.age < FALL);
        let before = self.head;
        let left = goal - self.head;
        let speed = if self.phase == Phase::Working { 1.0 / SWEEP } else { 2.2 };
        self.head += if self.motion { left.signum() * left.abs().min(dt * speed) } else { left };
        if self.phase == Phase::Working && self.motion {
            let (a, b) = (before.min(self.head) * BARS as f32, before.max(self.head) * BARS as f32);
            let to: Vec<usize> = (0..2).filter(|i| self.pick[*i]).collect();
            for (n, (at, _)) in BEATS.iter().enumerate() {
                if a <= *at as f32 && (*at as f32) < b {
                    self.flies.push(Fly { beat: n, to: (self.mode == Mode::Install).then(|| to[n % to.len()]), age: 0.0 });
                }
            }
        }
        if self.phase == Phase::Working {
            let mut p = self.progress.lock().unwrap();
            self.status = p.status.clone();
            let over = match &p.result {
                Some(Ok(_)) => self.head == (1.0 - if self.mode == Mode::Uninstall { 1.0 } else { 0.0 }) && self.flies.is_empty(),
                Some(Err(_)) => true,
                None => false,
            };
            if over {
                let r = p.result.take().unwrap();
                drop(p);
                self.ended = self.clock;
                match r {
                    Ok(_) => self.phase = Phase::Done,
                    Err(e) => (self.phase, self.status) = (Phase::Failed, e),
                }
            }
        }
    }

    // ---- los controles

    fn main_label(&self) -> String {
        match self.phase {
            Phase::Failed => return "Try again".into(),
            Phase::Done => return "Close".into(),
            _ => {}
        }
        let old = |i: usize| self.apps[i].version.as_deref().is_some_and(|v| v != VERSION);
        let up = (0..2).all(|i| !self.pick[i] || old(i));
        let app = match self.pick {
            [true, true] => "both",
            [true, false] => NAMES[AE],
            [false, true] => NAMES[C4],
            _ => return "Choose an app".into(),
        };
        match self.mode {
            Mode::Uninstall => format!("Remove from {app}"),
            Mode::Install if up => format!("Update {app}"),
            Mode::Install => format!("Install in {app}"),
        }
    }
    fn row(i: usize) -> Rect {
        rect(PAD + 292.0 * i as f32, 268.0, 276.0, 158.0)
    }
    fn button() -> Rect {
        rect(SIZE.0 - PAD - 236.0, 506.0, 236.0, 44.0)
    }
    pub fn controls(&self) -> Vec<(Act, Rect)> {
        let w = SIZE.0;
        let mut v = vec![];
        let still = self.phase != Phase::Working;
        if matches!(self.phase, Phase::Home | Phase::Failed) {
            v.extend((0..2).filter(|i| self.can(*i)).map(|i| (Act::Pick(i), Self::row(i))));
            if self.apps.iter().any(|a| a.version.is_some()) {
                v.push((Act::Switch, rect(w - PAD - 236.0 - 134.0, 506.0, 124.0, 44.0)));
            }
        }
        if self.phase == Phase::Done || (still && self.pick.contains(&true)) {
            v.push((Act::Main, Self::button()));
        }
        if self.sound.is_some() {
            v.push((Act::Sound, rect(w - 168.0 - 112.0, 14.0, 104.0, 26.0)));
        }
        v.push((Act::GitHub, rect(w - 104.0 - 64.0, 14.0, 64.0, 26.0)));
        v.push((Act::Minimize, rect(w - 94.0, 12.0, 30.0, 30.0)));
        if still {
            v.push((Act::Close, rect(w - 56.0, 12.0, 30.0, 30.0)));
        }
        v
    }
    pub fn at(&self, x: f32, y: f32) -> Option<Act> {
        self.controls().into_iter().find(|(_, r)| x >= r.left && x < r.right && y >= r.top && y < r.bottom).map(|c| c.0)
    }
    pub fn hover(&mut self, a: Option<Act>) -> bool {
        std::mem::replace(&mut self.hot, a) != a
    }
    pub fn next_focus(&mut self, back: bool) {
        let c = self.controls();
        let n = c.len();
        let i = match self.focus.and_then(|f| c.iter().position(|(a, _)| *a == f)) {
            Some(i) => (i + if back { n - 1 } else { 1 }) % n,
            None => if back { n - 1 } else { 0 },
        };
        self.focus = Some(c[i].0);
    }

    // ---- los textos

    fn message(&self) -> String {
        let un = self.mode == Mode::Uninstall;
        match self.phase {
            Phase::Working => format!("{}…", if self.status.is_empty() { "Starting" } else { &self.status }),
            Phase::Failed => self.status.clone(),
            Phase::Done if un => "AeBeat was removed. The markers in your projects stay. Restart the app if it's open.".into(),
            Phase::Done => match self.pick {
                [true, true] => "All set. Restart both apps if they're open, then open AeBeat from the menus shown above.".into(),
                _ => format!("All set. Restart {} if it's open, then open AeBeat from the menu shown above.", NAMES[if self.pick[AE] { AE } else { C4 }]),
            },
            Phase::Home if un => "Choose where to remove AeBeat from. The markers in your projects stay.".into(),
            Phase::Home if !(self.can(AE) || self.can(C4)) => "AeBeat needs After Effects 2024 or later, or Cinema 4D 2026 or later.".into(),
            Phase::Home if !self.pick.contains(&true) => "Click an app to include it.".into(),
            Phase::Home => "Click an app to include it or leave it out.".into(),
        }
    }
    fn where_to(&self, i: usize) -> String {
        if self.phase == Phase::Done && self.mode == Mode::Install && self.pick[i] {
            return ["Window > Extensions > AeBeat", "Extensions > AeBeat"][i].into();
        }
        let a = &self.apps[i];
        if a.years.is_empty() {
            return if i == AE { "Version 2024 or later wasn't found" } else { "Version 2026 or later wasn't found" }.into();
        }
        let y: Vec<String> = a.years.iter().map(|y| y.to_string()).collect();
        let list = match y.split_last() {
            Some((l, rest)) if !rest.is_empty() => format!("{} and {l}", rest.join(", ")),
            _ => y.concat(),
        };
        if a.unopened { format!("{list}. Open it once and come back") } else { list }
    }
    fn state(&self, i: usize) -> (String, Rgb) {
        if self.phase == Phase::Done && self.pick[i] {
            return if self.mode == Mode::Uninstall { ("Removed".into(), SOFT) } else { (format!("{VERSION} installed"), LIGHT) };
        }
        match &self.apps[i].version {
            Some(v) if v == "?" => ("Installed".into(), SOFT),
            Some(v) if v != VERSION && self.mode == Mode::Install => (format!("{v} to {VERSION}"), LIGHT),
            Some(v) => (format!("{v} installed"), SOFT),
            None if self.can(i) => ("Not installed yet".into(), SOFT),
            None => (String::new(), SOFT),
        }
    }

    // ---- el dibujo

    pub fn paint(&mut self, rt: &Canvas) -> Result<()> {
        let p = Painter::new(rt)?;
        let w = SIZE.0;
        unsafe {
            rt.SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
            rt.Clear(Some(&col(BASE, 1.0)));
        }
        p.text(&format!("Setup {VERSION}"), &self.f.small, rect(PAD, 17.0, 200.0, 20.0), SOFT, 1.0, Align::Left);
        self.logo(&p, PAD, 54.0, 54.0);
        p.text("AeBeat", &self.f.word, rect(108.0, 48.0, 480.0, 64.0), TEXT, 1.0, Align::Left);
        self.wave(&p);
        for i in 0..2 {
            self.card(&p, i)?;
        }
        self.flying(&p);
        let bad = self.phase == Phase::Failed;
        p.text(&self.message(), &self.f.wrap, rect(PAD, 442.0, w - 2.0 * PAD, 44.0), if bad { RED } else { TEXT }, 1.0, Align::Left);
        p.text("xjuanfxx", &self.f.small, rect(PAD, 518.0, 120.0, 20.0), SOFT, 1.0, Align::Left);
        match self.phase {
            Phase::Working => {
                let done = (self.head - self.rest()).abs() * 100.0;
                p.text(&format!("{done:.0}%"), &self.f.head, Self::button(), LIGHT, 1.0, Align::Right);
            }
            Phase::Home if !self.pick.contains(&true) => {
                p.fill(Self::button(), 10.0, RAISE, 0.6);
                p.text(&self.main_label(), &self.f.button, Self::button(), SOFT, 1.0, Align::Center);
            }
            _ => {}
        }
        for (a, r) in self.controls() {
            self.control(&p, a, r)?;
        }
        if self.phase == Phase::Done && self.mode == Mode::Install {
            self.burst(&p);
        }
        if let Some((_, r)) = self.focus.and_then(|f| self.controls().into_iter().find(|c| c.0 == f)) {
            p.stroke(Rect { left: r.left - 4.0, top: r.top - 4.0, right: r.right + 4.0, bottom: r.bottom + 4.0 }, 14.0, LIGHT, 1.0, 1.5);
        }
        Ok(())
    }

    fn control(&self, p: &Painter, a: Act, r: Rect) -> Result<()> {
        let hot = self.hot == Some(a);
        let (mx, my) = ((r.left + r.right) / 2.0, (r.top + r.bottom) / 2.0);
        match a {
            Act::Pick(_) => {}
            Act::GitHub => {
                p.fill(r, 6.0, RAISE.mix(TEXT, if hot { 0.16 } else { 0.0 }), 1.0);
                p.text("GitHub", &self.f.small, r, TEXT, 1.0, Align::Center);
            }
            Act::Sound => {
                let on = self.sound == Some(true);
                p.fill(r, 6.0, RAISE.mix(TEXT, if hot { 0.16 } else { 0.0 }), 1.0);
                for i in 0..4 {
                    let h = 2.0 + 11.0 * self.dance * self.echo[i * 3].max(0.12 + 0.12 * (self.time() * 6.0 + i as f32 * 1.7).sin());
                    p.fill(rect(r.left + 11.0 + 4.5 * i as f32, my - h / 2.0, 2.5, h), 1.2, if on { [HIT, LIGHT, SNARE, LIGHT][i] } else { SOFT }, 1.0);
                }
                p.text(if on { "Music on" } else { "Music off" }, &self.f.small, Rect { left: r.left + 34.0, ..r }, if on { TEXT } else { SOFT }, 1.0, Align::Left);
            }
            Act::Minimize | Act::Close => {
                if hot {
                    p.fill(r, 6.0, RAISE, 1.0);
                }
                if a == Act::Minimize {
                    p.line(mx - 5.5, my, mx + 5.5, my, TEXT, 1.0, 1.1);
                } else {
                    p.line(mx - 5.0, my - 5.0, mx + 5.0, my + 5.0, TEXT, 1.0, 1.1);
                    p.line(mx + 5.0, my - 5.0, mx - 5.0, my + 5.0, TEXT, 1.0, 1.1);
                }
            }
            Act::Switch => {
                if hot {
                    p.fill(r, 10.0, RAISE, 1.0);
                }
                let label = if self.mode == Mode::Install { "Remove AeBeat" } else { "Back" };
                p.text(label, &self.f.body, r, if hot { TEXT } else { SOFT }, 1.0, Align::Center);
            }
            Act::Main => {
                let (k, d) = (if hot { 0.14 } else { 0.0 }, 2.5 * self.press - 1.5 * self.swell);
                let r = Rect { left: r.left + d, top: r.top + d * 0.6, right: r.right - d, bottom: r.bottom - d * 0.6 };
                for i in 1..5 {
                    let e = 3.0 * i as f32;
                    p.fill(Rect { left: r.left - e, top: r.top - e, right: r.right + e, bottom: r.bottom + e }, 10.0 + e, ACCENT, 0.09 * self.swell);
                }
                self.gradient(p, r, 10.0, LIGHT.mix(WHITE, k), ACCENT.mix(WHITE, k + 0.1))?;
                p.text(&self.main_label(), &self.f.button, r, WELL, 1.0, Align::Center);
            }
        }
        Ok(())
    }

    fn gradient(&self, p: &Painter, r: Rect, rad: f32, a: Rgb, b: Rgb) -> Result<()> {
        let stops = [(0.0, a), (1.0, b)].map(|(position, c)| D2D1_GRADIENT_STOP { position, color: col(c, 1.0) });
        unsafe {
            let sc = p.rt.CreateGradientStopCollection(&stops, D2D1_GAMMA_2_2, D2D1_EXTEND_MODE_CLAMP)?;
            let br = p.rt.CreateLinearGradientBrush(&D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES { startPoint: v2(r.left, r.top), endPoint: v2(r.right, r.bottom) }, None, &sc)?;
            p.rt.FillRoundedRectangle(&D2D1_ROUNDED_RECT { rect: r, radiusX: rad, radiusY: rad }, &br);
        }
        Ok(())
    }

    /// Por que barra va lo que suena: en reposo da vueltas; trabajando, es el cabezal.
    fn playing(&self) -> f32 {
        if self.phase == Phase::Working || !self.motion { self.head * BARS as f32 } else { (self.clock / LOOP).fract() * (BARS as f32 + 40.0) - 4.0 }
    }
    /// La fuerza del ultimo golpe, que se apaga.
    fn energy(&self) -> f32 {
        if !self.motion {
            return 0.0;
        }
        let at = self.playing();
        let own = BEATS.iter().map(|b| at - b.0 as f32).filter(|d| *d >= 0.0).fold(0.0, |e: f32, d| e.max((-d * 0.24).exp()));
        own + (self.echo[0] - own) * self.dance
    }

    fn logo(&self, p: &Painter, x: f32, y: f32, s: f32) {
        p.fill(rect(x, y, s, s), s * 0.24, WELL, 1.0);
        let e = self.energy();
        // el cabezal y un golpe: ataque recto y caida en curva, en rebanadas de medio pixel
        let lift = if self.motion { 0.9 + 0.16 * e } else { 1.0 };
        p.fill(rect(x + s * 0.195, y + s * 0.148, s * 0.086, s * 0.704), s * 0.043, WHITE, 1.0);
        let (from, wide) = (x + s * 0.328, s * 0.5);
        let steps = (wide * 2.0) as usize;
        for i in 0..steps {
            let u = i as f32 / steps as f32;
            let h = s * (0.03 + 0.31 * lift * ((-1.9 * u).exp() - 0.15) / 0.85);
            let c = if u < 0.5 { HIT.mix(LIGHT, ((u - 0.12) / 0.38).clamp(0.0, 1.0)) } else { LIGHT.mix(ACCENT, (u - 0.5) * 2.0) };
            p.fill(rect(from + u * wide, y + s * 0.5 - h, wide / steps as f32 + 0.8, 2.0 * h), 0.0, c, 1.0);
        }
    }

    fn beat_x(beat: usize) -> f32 {
        PAD + 5.0 + beat as f32 * (SIZE.0 - 2.0 * PAD - 10.0) / BARS as f32
    }

    /// La onda: crece al abrir, suena en reposo y se colorea por donde ya paso el cabezal.
    fn wave(&self, p: &Painter) {
        let r = rect(PAD, 126.0, SIZE.0 - 2.0 * PAD, 124.0);
        let (w, mid, step) = (r.right - r.left, r.top + 50.0, Self::beat_x(1) - Self::beat_x(0));
        p.fill(r, 12.0, WELL, 1.0);
        p.fill(rect(r.left, r.top + 100.0, w, 24.0), 12.0, LANE, 1.0);
        p.fill(rect(r.left, r.top + 100.0, w, 12.0), 0.0, LANE, 1.0);
        let bad = self.phase == Phase::Failed;
        let (at, now, t) = (self.head * BARS as f32, self.playing(), self.time());
        for i in 0..BARS {
            let (h, k) = height(i);
            let grow = spring((t - 0.1 - 0.55 * i as f32 / BARS as f32) / 0.5).max(0.0);
            let d = now - i as f32;
            let glow = if !self.motion { 0.0 } else if d < 0.0 { (d * 0.9).exp() } else { (-d * 0.075).exp() };
            let glow = glow * if self.phase == Phase::Working { 0.8 } else { self.idle };
            // con musica, cada golpe sale del centro y llega a los bordes
            let far = (i as f32 - BARS as f32 / 2.0).abs() / (BARS as f32 / 2.0) * (self.echo.len() - 1) as f32;
            let kick = if self.motion { 1.0 + self.dance * (0.55 * self.echo[far as usize] - 0.3) } else { 1.0 };
            let h = (h * 41.0 * (0.94 + 0.2 * glow) * kick).min(46.0) * grow;
            let lit = unit(at - i as f32);
            let own = if k == usize::MAX { LIGHT } else { (if BEATS[k].1 { SNARE } else { HIT }).mix(LIGHT, 1.0 - (-((i - BEATS[k].0) as f32) * 0.22).exp()) };
            let show = lit.max(glow * 0.85);
            let c = ACCENT.mix(if bad { RED } else { own }, show);
            p.fill(rect(Self::beat_x(i), mid - h, step * 0.58, h * 2.0), step * 0.29, c, 0.38 + 0.62 * show);
        }
        for (b, snare) in BEATS {
            let k = unit((at - *b as f32) / 6.0);
            // en reposo, un eco del marcador cuando pasa el golpe
            let d = now - *b as f32;
            let echo = if self.motion && d >= 0.0 { (-d * 0.06).exp() * self.idle } else { 0.0 };
            let a = k.max(echo * 0.8);
            if a > 0.01 {
                let y = r.top + 105.0 - if k > 0.0 { 12.0 * (1.0 - k).powi(3) } else { 0.0 };
                self.marker(p, Self::beat_x(*b), y, if bad { RED } else if *snare { SNARE } else { HIT }, a);
            }
        }
        if self.phase == Phase::Working {
            let x = r.left + 5.0 + self.head * (w - 10.0);
            p.fill(rect(x - 0.75, r.top, 1.5, 124.0), 0.0, TEXT, 1.0);
            p.fill(rect(x - 5.0, r.top, 10.0, 8.0), 2.5, TEXT, 1.0);
        }
        p.stroke(r, 12.0, LINE, 0.7, 1.0);
    }

    fn marker(&self, p: &Painter, x: f32, y: f32, c: Rgb, a: f32) {
        p.fill(rect(x, y, 10.0, 14.0), 2.0, c, 0.42 * a);
        p.fill(rect(x, y, 2.4, 14.0), 1.0, c, a);
    }

    fn card(&self, p: &Painter, i: usize) -> Result<()> {
        let (t, on, up, hit) = (self.time(), self.ticks[i], self.lift[i], self.bump[i]);
        let enter = ease((t - 0.3 - 0.12 * i as f32) / 0.55);
        let since = self.clock - self.ended;
        let shake = if self.phase == Phase::Failed && self.pick[i] && self.motion { (since * 46.0).sin() * 8.0 * (-since * 7.0).exp() } else { 0.0 };
        let r0 = Self::row(i);
        let r = rect(r0.left + shake, r0.top + 26.0 * (1.0 - enter) - 3.0 * up, 276.0, 158.0);
        let done = self.phase == Phase::Done && self.pick[i];
        let can = self.can(i) || done;
        let a = enter * if can { 1.0 } else { 0.5 };
        let bad = self.phase == Phase::Failed && self.pick[i];

        p.fill(rect(r.left, r.top + 4.0 + 3.0 * up, 276.0, 158.0), 14.0, WELL, 0.5 * enter * on.max(up));
        p.fill(r, 14.0, LANE.mix(RAISE, 0.3 * on + 0.3 * up + 0.35 * hit), enter);
        // se va llenando con lo que cae
        if self.phase == Phase::Working && self.pick[i] {
            let k = if self.mode == Mode::Uninstall { self.head } else { unit(self.head - 0.05) / 0.95 };
            if k > 0.08 {
                p.fill(rect(r.left, r.top, 276.0 * k, 158.0), 14.0, ACCENT, 0.24);
            }
        }
        let edge = if bad { RED } else { LINE.mix(ACCENT, on).mix(LIGHT, (0.5 * up + hit).min(1.0)) };
        p.stroke(r, 14.0, edge, a, 1.0 + 0.6 * on + 0.8 * hit);

        let k = 1.0 + 0.08 * up + 0.16 * hit;
        self.icon(p, i, r.left + 46.0, r.top + 46.0, 56.0 * k, on.max(0.6 * up), a)?;
        p.text(NAMES[i], &self.f.head, rect(r.left + 18.0, r.top + 84.0, 250.0, 24.0), TEXT, a, Align::Left);
        p.text(&self.where_to(i), &self.f.small, rect(r.left + 18.0, r.top + 107.0, 250.0, 18.0), if done && self.mode == Mode::Install { TEXT } else { SOFT }, a, Align::Left);
        let (s, c) = self.state(i);
        p.text(&s, &self.f.small, rect(r.left + 18.0, r.top + 126.0, 250.0, 18.0), c, a, Align::Left);

        if can {
            let (cx, cy) = (r.right - 32.0, r.top + 32.0);
            let big = if done { 1.0 + 0.35 * (-since * 4.0).exp() * (since * 14.0).cos() } else { 1.0 };
            let q = 12.0 * big * (0.6 + 0.4 * spring(on));
            p.stroke(rect(cx - 12.0, cy - 12.0, 24.0, 24.0), 12.0, SOFT.mix(TEXT, up), (1.0 - on) * a, 1.5);
            p.fill(rect(cx - q, cy - q, 2.0 * q, 2.0 * q), q, if bad { RED } else { LIGHT }, on * a);
            // la marca se traza de un extremo al otro
            let (m, n) = (unit(on * 2.4 - 0.4), unit(on * 1.9 - 0.9));
            let (x0, y0, x1, y1, x2, y2) = (cx - 5.2 * big, cy + 0.4, cx - 1.6 * big, cy + 4.0 * big, cx + 5.4 * big, cy - 4.0 * big);
            if m > 0.0 {
                p.line(x0, y0, x0 + (x1 - x0) * m, y0 + (y1 - y0) * m, WELL, a, 2.2);
            }
            if n > 0.0 {
                p.line(x1, y1, x1 + (x2 - x1) * n, y1 + (y2 - y1) * n, WELL, a, 2.2);
            }
        }
        Ok(())
    }

    /// After Effects: tres capas y su cabezal. Cinema 4D: un cubo que gira.
    fn icon(&self, p: &Painter, i: usize, cx: f32, cy: f32, s: f32, on: f32, a: f32) -> Result<()> {
        let u = s / 56.0;
        let dim = |c: Rgb| LINE.mix(c, on);
        p.fill(rect(cx - s / 2.0, cy - s / 2.0, s, s), s * 0.25, WELL, a);
        if i == AE {
            for (n, c) in [HIT, LIGHT, SNARE].into_iter().enumerate() {
                let sway = (self.spin[AE] * 1.4 + n as f32 * 1.9).sin() * 4.0;
                p.fill(rect(cx + ([-17.0, -11.0, -15.0][n] + sway) * u, cy + (-14.0 + 10.5 * n as f32) * u, [24.0, 26.0, 21.0][n] * u, 7.0 * u), 2.2 * u, dim(c), a);
            }
            let x = cx + (-15.0 + 30.0 * (0.5 - 0.5 * (self.spin[AE] * 0.9).cos())) * u;
            p.fill(rect(x - 0.8 * u, cy - 19.0 * u, 1.6 * u, 38.0 * u), 0.8, dim(TEXT), a);
            p.fill(rect(x - 3.5 * u, cy - 19.0 * u, 7.0 * u, 5.0 * u), 1.6 * u, dim(TEXT), a);
            return Ok(());
        }
        let (sy, cyaw) = self.spin[C4].sin_cos();
        let (sp, cp) = 0.52f32.sin_cos();
        // gira sobre la vertical y se mira un poco desde arriba; z hacia quien mira
        let turn = |[x, y, z]: [f32; 3]| {
            let (x, z) = (x * cyaw + z * sy, z * cyaw - x * sy);
            [x, y * cp + z * sp, z * cp - y * sp]
        };
        for (n, x, y) in [([0.0, -1.0, 0.0], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0]), ([1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]), ([-1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]), ([0.0, 0.0, 1.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]), ([0.0, 0.0, -1.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0])] {
            let face = turn(n);
            if face[2] <= 0.01 {
                continue;
            }
            let v = [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)].map(|(k, l)| {
                let q = turn([0, 1, 2].map(|c| (n[c] + x[c] * k + y[c] * l) * 11.6 * u));
                v2(cx + q[0], cy + q[1])
            });
            let c = if n[1] < 0.0 { SNARE.mix(LIGHT, 0.35) } else { WELL.mix(LIGHT, 0.42 + 0.5 * unit(0.5 - 0.6 * face[0])) };
            let g = self.g.shape(v[0], |s| unsafe { s.AddLines(&v[1..]) })?;
            unsafe {
                p.rt.FillGeometry(&g, p.brush(dim(c), a), None);
                p.rt.DrawGeometry(&g, p.brush(WELL, a), 1.4 * u, None);
            }
        }
        Ok(())
    }

    /// Los marcadores en el aire.
    fn flying(&self, p: &Painter) {
        for f in &self.flies {
            let (beat, snare) = BEATS[f.beat];
            let (k, x0, y0) = (unit(f.age / FALL), Self::beat_x(beat), 231.0);
            let c = if snare { SNARE } else { HIT };
            match f.to {
                Some(i) => {
                    let r = Self::row(i);
                    let (x1, y1) = (r.left + 41.0, r.top + 39.0);
                    let s = k * k * (3.0 - 2.0 * k);
                    let y = y0 + (y1 - y0) * k * k - 34.0 * (k * std::f32::consts::PI).sin();
                    // con estela
                    for n in (0..5).rev() {
                        let b = (k - 0.05 * n as f32).max(0.0);
                        let q = b * b * (3.0 - 2.0 * b);
                        let yy = y0 + (y1 - y0) * b * b - 34.0 * (b * std::f32::consts::PI).sin();
                        self.marker(p, x0 + (x1 - x0) * q, yy, c, 0.16 * (5 - n) as f32 / 5.0);
                    }
                    self.marker(p, x0 + (x1 - x0) * s, y, c, 1.0);
                }
                None => self.marker(p, x0 + 26.0 * k * (beat as f32).sin(), y0 - 30.0 * k + 150.0 * k * k, c, 1.0 - k),
            }
        }
    }

    /// Al terminar, cada tarjeta suelta un puñado de marcadores.
    fn burst(&self, p: &Painter) {
        let t = self.clock - self.ended;
        if !self.motion || t > 1.5 {
            return;
        }
        for i in (0..2).filter(|i| self.pick[*i]) {
            let r = Self::row(i);
            for n in 0..26 {
                let f = n as f32 + 31.0 * i as f32;
                let rnd = |m: f32| (f * m).sin().abs();
                let (dir, v) = (f * 2.399, 110.0 + 210.0 * rnd(3.7));
                let (x, y) = (r.right - 32.0 + dir.cos() * v * t, r.top + 32.0 + (dir.sin() * v - 120.0) * t + 330.0 * t * t);
                let (s, c) = (f + t * (4.0 - 8.0 * rnd(5.3))).sin_cos();
                unsafe {
                    p.rt.SetTransform(&Matrix3x2 { M11: c, M12: s, M21: -s, M22: c, M31: x, M32: y });
                    self.marker(p, -5.0, -7.0, [HIT, SNARE, LIGHT, ACCENT][n % 4], unit(1.6 - t * 1.25));
                    p.rt.SetTransform(&Matrix3x2 { M11: 1.0, M12: 0.0, M21: 0.0, M22: 1.0, M31: 0.0, M32: 0.0 });
                }
            }
        }
    }
}
