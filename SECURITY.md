# Security

Report a vulnerability privately from the repository's **Security > Report a vulnerability** page,
not in a public issue.

A panel with Node access can do anything the user can, so AeBeat treats songs, saved settings and
GitHub's answers as untrusted:

- **Songs.** ffmpeg runs without a shell, reads only real audio and video formats, and cannot open
  network addresses or playlists that point to other files. Length is capped at 15 minutes.
- **Panel data.** Every number, name and marker is checked before it is used, and text is never
  inserted as HTML. The content security policy blocks inline scripts and every connection except
  `api.github.com`.
- **Links.** The panel opens only the addresses written in `extension/js/app.js`.
- **Updates.** Downloads come only from this repository's releases, over HTTPS, and redirects outside
  GitHub are refused. The installer runs only if it matches its SHA-256. That checksum is published
  next to the installer: it catches broken or altered downloads, not a compromised GitHub account.
