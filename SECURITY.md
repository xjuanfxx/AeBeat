# Security

Report a vulnerability privately from the repository's **Security > Report a vulnerability** page,
not in a public issue.

A panel with Node access can do anything the user can, so AeBeat treats songs, saved settings and
GitHub's answers as untrusted:

- **Songs.** The file is decoded by the panel's own browser engine; no other program runs. Size is
  capped at 500 MB and length at 15 minutes.
- **After Effects.** Names and markers travel as plain JSON, so a file or layer name can't become a
  script. AeBeat changes only the layers it created, in one undo step.
- **Cinema 4D.** The plugin serves the panel on `127.0.0.1` only, behind a random key that changes every time it opens. It checks the
  address and origin of each request, so other web pages can't read your song or change your scene. It serves only the panel's own
  files and the chosen song.
- **Panel data.** Every number, name and marker is checked before it is used, and text is never
  inserted as HTML. The content security policy blocks inline scripts and every connection except
  `api.github.com` and the panel's own address.
- **Links.** The panel opens only the addresses written in `extension/js/app.js`.
- **Updates.** Downloads come only from this repository's releases, over HTTPS, and redirects outside
  GitHub are refused. The installer runs only if it matches its SHA-256. That checksum is published
  next to the installer: it catches broken or altered downloads, not a compromised GitHub account.
