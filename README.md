<p align="center">
  <a href="https://xjuanfxx.github.io/AeBeat/"><img src="docs/img/banner.webp" alt="AeBeat. Every hit, every snare, every beat: song markers for After Effects and Cinema 4D" width="100%"></a>
</p>

<p align="center">
  <a href="https://github.com/xjuanfxx/AeBeat/releases/latest"><img src="https://img.shields.io/github/v/release/xjuanfxx/AeBeat?style=for-the-badge&labelColor=1E1E2E&color=7A80C2&label=Download" alt="Download the latest release"></a>
  <img src="https://img.shields.io/badge/After%20Effects-2024%E2%80%932027-7A80C2?style=for-the-badge&labelColor=1E1E2E" alt="After Effects 2024 to 2027">
  <img src="https://img.shields.io/badge/Cinema%204D-2026%E2%80%932027-7A80C2?style=for-the-badge&labelColor=1E1E2E" alt="Cinema 4D 2026 to 2027">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-7A80C2?style=for-the-badge&labelColor=1E1E2E" alt="GPL-3.0 license"></a>
</p>

AeBeat listens to a song and finds its hits, snares and tempo, so you can sync an edit without
placing markers by ear. You see them on the waveform, fix what you want, and send them to
After Effects or Cinema 4D.

**[Try it in your browser](https://xjuanfxx.github.io/AeBeat/)**, with a demo song or your own. Nothing to install.

## Install

Download it from the [latest release](https://github.com/xjuanfxx/AeBeat/releases/latest).

**Windows**

- **AeBeat-Setup.exe** (recommended): finds After Effects and Cinema 4D, and installs AeBeat in one or both. It also updates and removes it.

If Windows says it protected your PC, choose **More info > Run anyway**. The installer isn't signed yet.

**After Effects 2024 or later, by hand**

- **AeBeat.zxp**: open it with a ZXP installer, such as ZXP/UXP Installer from aescripts.
- **AeBeat.zip**, if the ZXP doesn't install: unzip it and copy the `com.xjuanfxx.aebeat` folder to
  `%APPDATA%\Adobe\CEP\extensions` on Windows or `~/Library/Application Support/Adobe/CEP/extensions` on Mac.

Restart After Effects and open **Window > Extensions > AeBeat**.

**Cinema 4D 2026 or later, by hand**

- **AeBeat-C4D.zip**: in Cinema 4D, open **Edit > Preferences > Open Preferences Folder**, and unzip it into the `plugins` folder there.

Restart Cinema 4D and open **Extensions > AeBeat**.

> [!NOTE]
> AeBeat is tested on Windows. It is built to run on Mac too, but nobody has confirmed it yet. If you try it there,
> [tell us how it went](https://github.com/xjuanfxx/AeBeat/issues).

## What it finds

| Lane | What it marks |
| --- | --- |
| **Hits** | Every heavy hit: kick, 808 or both together |
| **Snares** | Snares and claps |
| **Impacts** | Explosions and booms added as sound effects, as one block |
| **Beats** | A grid from the tempo: every half beat, beat, two beats or bar |

> [!TIP]
> Use the clean song, without sound effects. Explosions and risers can hide hits or look like them.

## In After Effects

1. Open your composition and select the song. If it is the only layer with audio, you don't need to select it.
2. Press **Analyze song**. A song takes a few seconds, and nothing leaves your computer.
3. Fix what you want and press **Add markers**.

Each kind of marker gets its own guide layer above the song, so your layers stay as they were. Press
**Add markers** again after a change and AeBeat replaces only its own layers. One undo removes everything.
Markers follow the song's position, trim and speed. WAV, AIFF, MP3, M4A and MP4 work.

## In Cinema 4D

The same panel, as a dockable window, for Cinema 4D 2026 and 2027.

1. Open **Extensions > AeBeat** and press **Analyze song**. AeBeat uses the sound track of your scene; if there isn't one, you choose
   a song and it is added to the scene. With several sounds, select the object that has your song.
2. Fix what you want and press **Add markers**.

Markers go on the timeline, on the nearest frame, with a color for each kind. Impacts get their length. Adding again replaces only
AeBeat's own markers, and one undo brings the previous ones back.

To run it from the source, start Cinema 4D with `g_additionalModulePath="path/to/AeBeat/cinema4d"`.

## Markers from FL Studio

If you mark the hits yourself in FL Studio, AeBeat uses your markers instead of looking for them.

1. In the Playlist, press **Alt+T** on each hit and name it. The name picks the lane:

   | Name contains | Lane |
   | --- | --- |
   | Hit, Kick, 808, Bass, Drop | Hits |
   | Snare, Clap | Snares |
   | Impact, Boom, FX | Impacts |
   | Anything else, or no name | The closest kind of sound there, or Hits |

2. Export the song as **WAV** with **Save playlist markers** on. With **Save note markers**, the notes of a silent pattern count too. **Save tempo information** also brings the exact tempo.
3. Analyze that WAV in After Effects or Cinema 4D as always. **Auto detect**, under the waveform, switches to AeBeat's own markers.

WAV files with markers from Edison and other audio editors work too. Songs without markers are analyzed as always.

## The panel

<p align="center"><img src="docs/img/panel.webp" alt="The AeBeat panel with the waveform, four marker lanes and a control for each one" width="100%"></p>

- **Click a lane** to add a marker, **drag** to move it, **right-click** to remove it.
- **Drag over an empty area** to select several and move or delete them together.
- **The trash button** next to **Add markers** removes AeBeat's markers from your composition or scene, and leaves yours alone.
- **Press H, S or I** while the song plays to mark hits, snares and impacts live.
- **Snap** puts each marker on the nearest attack. **Click** plays a sound on every marker, to check them by ear.
- **Settings > Waveform** changes how the song is drawn. **Full** shows the whole sound, like a DAW; **Layers** separates lows, mids and highs; **Simple** shows only the lows.
- The knobs decide how many hits and snares to keep. Weak ones stay as outlines: click one to add it.

| Key | Action |
| --- | --- |
| Space | Play / pause |
| H, S, I | Add a hit, snare or impact at the playhead |
| Left / Right | Nudge the selected markers 10 ms |
| Delete | Remove the selected markers |
| Ctrl+A | Select every marker |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Wheel, Shift+Wheel | Zoom, scroll |

On Mac, use Cmd instead of Ctrl.

## Make it yours

<table>
  <tr>
    <td width="42%"><img src="docs/img/settings.webp" alt="Settings with themes, marker colors, interface size and updates"></td>
    <td width="58%"><img src="docs/img/themes.webp" alt="The panel in Tokyo Night, Rosé Pine, Nord and Gruvbox"></td>
  </tr>
</table>

Eleven themes, shared with [AeConsole](https://github.com/xjuanfxx/aeconsole), a color for each kind of marker,
four interface sizes and two waveform styles. Settings also checks for updates.

## Work on it

Open `extension/index.html` in a browser to see the panel with the demo beat.

| Folder | What it has |
| --- | --- |
| `extension` | The panel, the song analysis and the After Effects part |
| `cinema4d` | The Cinema 4D plugin, which shows the same panel |
| `site` | The [website](https://xjuanfxx.github.io/AeBeat/). `python tools/site.py` builds it in `build/site` as a single HTML file |
| `setup` | The Windows installer, in Rust. It carries the packaged files from `dist` |
| `tools` | Packaging for releases |

Tests, with Node 22 and Python 3.11 or later:

```
node --test tests/*.test.js
python -m unittest discover tests
```

## Roadmap

- [x] Hit, snare, impact and tempo detection
- [x] Panel with editing, themes and updates
- [x] Read the audio of a layer and create the markers in After Effects
- [x] Cinema 4D
- [ ] Confirm it on Mac
- [ ] Windows installer

## Credits

Made by **[JuanFX](https://xjuanfx.com/socials)**. Fonts:
[Archivo](https://github.com/Omnibus-Type/Archivo) and
[Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans), under the SIL Open Font License.
Default colors based on [Catppuccin](https://github.com/catppuccin/catppuccin) Mocha.

## License

[GPL-3.0](LICENSE), except the music in `site/songs`: it was made with Suno's free plan, so it is for non-commercial use only. See [SECURITY.md](SECURITY.md) for how AeBeat handles untrusted files and updates.
