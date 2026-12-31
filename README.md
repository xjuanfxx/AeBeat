<p align="center">
  <img src="docs/img/banner.webp" alt="AeBeat: every hit, snare and beat of your song, marked for After Effects" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-In%20development-F9E2AF?style=for-the-badge&labelColor=1E1E2E" alt="In development">
  <img src="https://img.shields.io/badge/After%20Effects-2024%E2%80%932027-7A80C2?style=for-the-badge&labelColor=1E1E2E" alt="After Effects 2024 to 2027">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-7A80C2?style=for-the-badge&labelColor=1E1E2E" alt="GPL-3.0 license"></a>
</p>

AeBeat listens to a song and finds its hits, snares and tempo, so you can sync an edit without
placing markers by ear. You see them on the waveform, fix what you want, and send them to
After Effects.

> [!NOTE]
> **There is no release yet.** The analyzer and the panel work, and you can try the panel in a browser.
> Reading a layer's audio and creating the markers inside After Effects come next.

## What it finds

| Lane | What it marks |
| --- | --- |
| **Hits** | Every heavy hit: kick, 808 or both together |
| **Snares** | Snares and claps |
| **Impacts** | Explosions and booms added as sound effects, as one block |
| **Beats** | A grid from the tempo: every half beat, beat, two beats or bar |

> [!TIP]
> Use the clean song, without sound effects. Explosions and risers can hide hits or look like them.

## The panel

<p align="center"><img src="docs/img/panel.webp" alt="The AeBeat panel with the waveform, four marker lanes and a control for each one" width="100%"></p>

- **Click a lane** to add a marker, **drag** to move it, **right-click** to remove it.
- **Drag over an empty area** to select several and move or delete them together.
- **Press H, S or I** while the song plays to mark hits, snares and impacts live.
- **Snap** puts each marker on the nearest attack. **Click** plays a sound on every marker, to check them by ear.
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

## Make it yours

<table>
  <tr>
    <td width="42%"><img src="docs/img/settings.webp" alt="Settings with themes, marker colors, interface size and updates"></td>
    <td width="58%"><img src="docs/img/themes.webp" alt="The panel in Tokyo Night, Rosé Pine, Nord and Gruvbox"></td>
  </tr>
</table>

Eleven themes, shared with [AeConsole](https://github.com/xjuanfxx/aeconsole), a color for each kind of marker,
four interface sizes and two waveform styles. Settings also checks for updates.

## Try it

The panel, with a demo beat: open `extension/index.html` in a browser.

The analyzer needs Python 3.11 or later, numpy and ffmpeg:

```
pip install numpy
python analyzer/analyzer.py song.wav result.json
```

Tests:

```
node --test tests/updater.test.js
python -m unittest discover tests
```

## Roadmap

- [x] Hit, snare, impact and tempo detection
- [x] Panel with editing, themes and updates
- [ ] Read the audio of a layer and create the markers in After Effects
- [ ] Windows installer
- [ ] Cinema 4D

## Credits

Made by **[JuanFX](https://xjuanfx.com/socials)**. Fonts:
[Archivo](https://github.com/Omnibus-Type/Archivo) and
[Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans), under the SIL Open Font License.
Default colors based on [Catppuccin](https://github.com/catppuccin/catppuccin) Mocha.

## License

[GPL-3.0](LICENSE). See [SECURITY.md](SECURITY.md) for how AeBeat handles untrusted files and updates.
