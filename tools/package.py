"""Prepara los archivos de una release.
Uso: python tools/package.py stage [etiqueta]   deja la carpeta por firmar en build/
     python tools/package.py finish firmado.zxp deja AeBeat.zxp, AeBeat.zip, AeBeat-C4D.zip y sus SHA-256 en dist/
     python tools/package.py setup AeBeat-Setup.exe   anade el instalador ya compilado a dist/"""
import hashlib, os, re, shutil, sys, zipfile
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


def write_zip(src, out, prefix=""):
    names = sorted(os.path.relpath(os.path.join(d, n), src).replace(os.sep, "/") for d, _, ns in os.walk(src) for n in ns)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name in names:
            i = zipfile.ZipInfo(prefix + name, (2026, 1, 1, 0, 0, 0))
            i.compress_type, i.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
            with open(os.path.join(src, name), "rb") as f:
                z.writestr(i, f.read())
    return len(names)


def checksum(path):
    with open(path, "rb") as f:
        h = hashlib.sha256(f.read()).hexdigest()
    with open(path + ".sha256", "w", newline="\n") as f:
        f.write(f"{h}  {os.path.basename(path)}\n")
    print(f"{os.path.basename(path)}: {os.path.getsize(path) // 1024} KB, {h}")


def cinema4d(out):
    """El plugin de Cinema 4D con el mismo panel dentro."""
    src = os.path.join(ROOT, "build", "cinema4d")
    shutil.rmtree(src, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, "cinema4d"), src, ignore=shutil.ignore_patterns("__pycache__"))
    shutil.copytree(os.path.join(ROOT, "extension"), os.path.join(src, "panel"), ignore=shutil.ignore_patterns("CSXS", "jsx"))
    shutil.copy(os.path.join(ROOT, "LICENSE"), src)
    write_zip(src, out, "AeBeat/")


def stage(tag):
    """La carpeta que se firma: build/com.xjuanfxx.aebeat"""
    if tag and re.search(r"^PLUGIN_ID = 10000\d\d\b", read("cinema4d/aebeat.pyp"), re.M):
        raise SystemExit("cinema4d/aebeat.pyp still has a test plugin ID. Get one from Maxon before a release")
    v, out = version(tag), os.path.join(ROOT, "build", FOLDER)
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, "extension"), out)
    shutil.copy(os.path.join(ROOT, "LICENSE"), out)
    print(f"AeBeat {v} ready to sign")


def finish(zxp):
    """El ZIP sale del ZXP ya firmado: lleva la firma, asi la carpeta se puede copiar a mano."""
    dist, signed = os.path.join(ROOT, "dist"), os.path.join(ROOT, "build", "signed")
    shutil.rmtree(signed, ignore_errors=True)
    with zipfile.ZipFile(zxp) as z:
        z.extractall(signed)
    for f in ("META-INF/signatures.xml", "CSXS/manifest.xml", "index.html", "js/panel.js", "js/analyzer.js", "jsx/host.jsx"):
        if not os.path.isfile(os.path.join(signed, f)):
            raise SystemExit(f"The ZXP has no {f}")
    os.makedirs(dist, exist_ok=True)
    shutil.copy(zxp, os.path.join(dist, "AeBeat.zxp"))
    write_zip(signed, os.path.join(dist, "AeBeat.zip"), FOLDER + "/")
    cinema4d(os.path.join(dist, "AeBeat-C4D.zip"))
    for f in ("AeBeat.zxp", "AeBeat.zip", "AeBeat-C4D.zip"):
        checksum(os.path.join(dist, f))


def setup(exe):
    """El instalador de Windows, que ya lleva dentro el ZXP y el plugin de Cinema 4D."""
    out = os.path.join(ROOT, "dist", "AeBeat-Setup.exe")
    shutil.copy(exe, out)
    checksum(out)


if __name__ == "__main__":
    if sys.argv[1:2] == ["stage"] and len(sys.argv) <= 3:
        stage(sys.argv[2] if len(sys.argv) > 2 else None)
    elif sys.argv[1:2] == ["finish"] and len(sys.argv) == 3:
        finish(sys.argv[2])
    elif sys.argv[1:2] == ["setup"] and len(sys.argv) == 3:
        setup(sys.argv[2])
    else:
        raise SystemExit(__doc__)
