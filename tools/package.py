"""Prepara dist/AeBeat.zip y su SHA-256.
Uso: python tools/package.py [etiqueta]   (con etiqueta, exige que coincida con la version)"""
import hashlib, os, re, sys, zipfile
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FOLDER = "com.xjuanfxx.aebeat"


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


def version(tag=None):
    v = re.search(r"version: '(\d+\.\d+\.\d+)'", read("extension/js/app.js"))
    if not v:
        raise SystemExit("extension/js/app.js has no valid version")
    v, m = v[1], read("extension/CSXS/manifest.xml")
    found = re.findall(r'ExtensionBundleVersion="([^"]+)"', m) + re.findall(r'<Extension Id="[^"]+" Version="([^"]+)"', m)
    if found != [v, v]:
        raise SystemExit(f"app.js says {v} and manifest.xml says {found}")
    if tag and tag != "v" + v:
        raise SystemExit(f"Tag {tag} doesn't match the version (v{v})")
    return v


def main(tag):
    v, dist = version(tag), os.path.join(ROOT, "dist")
    os.makedirs(dist, exist_ok=True)
    out, files = os.path.join(dist, "AeBeat.zip"), {"LICENSE": "LICENSE", "analyzer/analyzer.py": "analyzer/analyzer.py"}
    ext = os.path.join(ROOT, "extension")
    for d, _, names in os.walk(ext):
        for n in names:
            rel = os.path.relpath(os.path.join(d, n), ext).replace(os.sep, "/")
            files[rel] = "extension/" + rel
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name in sorted(files):  # orden y fecha fijos: el mismo codigo da el mismo zip
            i = zipfile.ZipInfo(f"{FOLDER}/{name}", (2026, 1, 1, 0, 0, 0))
            i.compress_type, i.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
            with open(os.path.join(ROOT, files[name]), "rb") as f:
                z.writestr(i, f.read())
    with open(out, "rb") as f:
        h = hashlib.sha256(f.read()).hexdigest()
    with open(out + ".sha256", "w", newline="\n") as f:
        f.write(f"{h}  AeBeat.zip\n")
    print(f"AeBeat {v}: {len(files)} files, {os.path.getsize(out) // 1024} KB, {h}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
