//! La musica del instalador: un bucle dentro del exe, descodificado en memoria y tocado con waveOut.
//!
//! El archivo lleva un poco del final antes y del principio despues, asi que cualquier tramo de `FRAMES` muestras
//! cierra sin que se note, sea cual sea el retardo que añada el MP3.

use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::Relaxed};
use std::sync::{Arc, OnceLock};
use windows::Win32::Media::Audio::*;

const MP3: &[u8] = include_bytes!("../../site/songs/keygen.mp3");
const RATE: usize = 44100;
const FRAMES: usize = 1_779_224;
const START: usize = 5500;
/// muestras por cada valor de `beat`
const HOP: usize = 441;
const VOLUME: f32 = 0.28;

pub struct Song {
    pub pcm: Vec<i16>,
    /// cuanto pegan los graves, 0-1, cada 10 ms
    beat: Vec<f32>,
}

impl Song {
    pub fn load() -> Option<Song> {
        let d = nanomp3::decode_all::<i16>(MP3);
        let pcm = d.samples.get(START * 2..(START + FRAMES) * 2)?.to_vec();
        let k = 1.0 - (-std::f32::consts::TAU * 140.0 / RATE as f32).exp();
        let (mut a, mut b) = (0.0, 0.0);
        let mut beat: Vec<f32> = pcm
            .chunks(HOP * 2)
            .map(|c| {
                let e: f32 = c.chunks_exact(2).map(|s| {
                    a += ((s[0] as f32 + s[1] as f32) / 65536.0 - a) * k;
                    b += (a - b) * k;
                    b * b
                }).sum();
                (e / HOP as f32).sqrt()
            })
            .collect();
        let mut v = beat.clone();
        v.sort_by(f32::total_cmp);
        let (lo, hi) = (v[v.len() / 5], v[v.len() * 19 / 20]);
        let mut held = 0.0f32;
        for x in &mut beat {
            // sube de golpe y baja despacio
            held = ((*x - lo) / (hi - lo).max(1e-6)).clamp(0.0, 1.0).max(held * 0.92);
            *x = held;
        }
        Some(Song { pcm, beat })
    }
    pub fn level(&self, secs: f32) -> f32 {
        self.beat[(secs.max(0.0) * (RATE / HOP) as f32) as usize % self.beat.len()]
    }
}

#[derive(Default)]
struct Shared {
    on: AtomicBool,
    quit: AtomicBool,
    broken: AtomicBool,
    /// muestras que ya salieron por los altavoces
    at: AtomicU32,
    song: OnceLock<Song>,
}

pub struct Player {
    s: Arc<Shared>,
    thread: Option<std::thread::JoinHandle<()>>,
}

impl Player {
    pub fn new(on: bool) -> Player {
        let s = Arc::new(Shared::default());
        s.on.store(on, Relaxed);
        let t = s.clone();
        let thread = std::thread::Builder::new().spawn(move || {
            if play(&t).is_none() {
                t.broken.store(true, Relaxed);
            }
        });
        Player { s, thread: thread.ok() }
    }
    /// `None` si no hay por donde sonar.
    pub fn on(&self) -> Option<bool> {
        (self.thread.is_some() && !self.s.broken.load(Relaxed)).then(|| self.s.on.load(Relaxed))
    }
    pub fn toggle(&self) {
        self.s.on.fetch_xor(true, Relaxed);
    }
    /// El golpe que sono hace `ago` segundos.
    pub fn level(&self, ago: f32) -> f32 {
        self.s.song.get().map_or(0.0, |s| s.level(self.s.at.load(Relaxed) as f32 / RATE as f32 - ago))
    }
}
impl Drop for Player {
    /// Se apaga en unas centesimas, sin chasquido.
    fn drop(&mut self) {
        self.s.quit.store(true, Relaxed);
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

fn play(s: &Shared) -> Option<()> {
    let song = Song::load()?;
    let _ = s.song.set(song);
    let song = s.song.get()?;
    const N: usize = 6;
    const LEN: usize = 882;
    let f = WAVEFORMATEX { wFormatTag: WAVE_FORMAT_PCM as u16, nChannels: 2, nSamplesPerSec: RATE as u32, nAvgBytesPerSec: RATE as u32 * 4, nBlockAlign: 4, wBitsPerSample: 16, cbSize: 0 };
    let size = std::mem::size_of::<WAVEHDR>() as u32;
    let mut out = HWAVEOUT::default();
    unsafe {
        if waveOutOpen(Some(&mut out), WAVE_MAPPER, &f, None, None, CALLBACK_NULL) != 0 {
            return None;
        }
        let mut data = vec![[0i16; LEN * 2]; N];
        let mut heads: Vec<WAVEHDR> = data.iter_mut().map(|d| WAVEHDR { lpData: windows::core::PSTR(d.as_mut_ptr() as *mut u8), dwBufferLength: (LEN * 4) as u32, ..Default::default() }).collect();
        for h in &mut heads {
            waveOutPrepareHeader(out, h, size);
            h.dwFlags |= WHDR_DONE;
        }
        // cuantas muestras de cancion hay escritas; en silencio no avanza
        let (mut at, mut gain, mut i, mut ok, mut last) = (0usize, 0.0f32, 0, true, 0);
        while ok && last < N {
            // lectura volatil: lo cambia el controlador de sonido
            if std::ptr::read_volatile(&heads[i]).dwFlags & WHDR_DONE == 0 {
                std::thread::sleep(std::time::Duration::from_millis(4));
                continue;
            }
            let quit = s.quit.load(Relaxed);
            let goal = if s.on.load(Relaxed) && !quit { VOLUME } else { 0.0 };
            // entra en medio segundo y se calla en 40 ms
            let step = if goal > gain { 1.0 / (0.5 * RATE as f32) } else { 1.0 / (0.04 * RATE as f32) };
            for n in 0..LEN {
                gain += (goal - gain).clamp(-step, step);
                for c in 0..2 {
                    data[i][n * 2 + c] = (song.pcm[at * 2 + c] as f32 * gain) as i16;
                }
                if gain > 0.0 {
                    at = (at + 1) % FRAMES;
                }
            }
            s.at.store(((at + FRAMES - (N * LEN).min(at)) % FRAMES) as u32, Relaxed);
            heads[i].dwFlags &= !WHDR_DONE;
            ok = waveOutWrite(out, &mut heads[i], size) == 0;
            i = (i + 1) % N;
            // al salir, se espera a que suene lo que queda
            last += (quit && gain == 0.0) as usize;
        }
        waveOutReset(out);
        for h in &mut heads {
            waveOutUnprepareHeader(out, h, size);
        }
        waveOutClose(out);
    }
    s.quit.load(Relaxed).then_some(())
}
