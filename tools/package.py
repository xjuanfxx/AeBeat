"""Prepara los archivos de una release.
Uso: python tools/package.py stage [etiqueta]   deja la carpeta por firmar en build/
     python tools/package.py finish firmado.zxp deja AeBeat.zxp, AeBeat.zip y sus SHA-256 en dist/"""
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


def stage(tag):
    """La carpeta que se firma: build/com.xjuanfxx.aebeat"""
    v, out = version(tag), os.path.join(ROOT, "build", FOLDER)
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, "extension"), out)
    os.makedirs(os.path.join(out, "analyzer"))
    shutil.copy(os.path.join(ROOT, "analyzer", "analyzer.py"), os.path.join(out, "analyzer"))
    shutil.copy(os.path.join(ROOT, "LICENSE"), out)
    print(f"AeBeat {v} ready to sign")


def finish(zxp):
    """El ZIP sale del ZXP ya firmado: lleva la firma, asi la carpeta se puede copiar a mano."""
    dist, signed = os.path.join(ROOT, "dist"), os.path.join(ROOT, "build", "signed")
    shutil.rmtree(signed, ignore_errors=True)
    with zipfile.ZipFile(zxp) as z:
        z.extractall(signed)
    for f in ("META-INF/signatures.xml", "CSXS/manifest.xml", "index.html", "js/panel.js", "analyzer/analyzer.py"):
        if not os.path.isfile(os.path.join(signed, f)):
            raise SystemExit(f"The ZXP has no {f}")
    os.makedirs(dist, exist_ok=True)
    shutil.copy(zxp, os.path.join(dist, "AeBeat.zxp"))
    write_zip(signed, os.path.join(dist, "AeBeat.zip"), FOLDER + "/")
    for f in ("AeBeat.zxp", "AeBeat.zip"):
        checksum(os.path.join(dist, f))


if __name__ == "__main__":
    if sys.argv[1:2] == ["stage"] and len(sys.argv) <= 3:
        stage(sys.argv[2] if len(sys.argv) > 2 else None)
    elif sys.argv[1:2] == ["finish"] and len(sys.argv) == 3:
        finish(sys.argv[2])
    else:
        raise SystemExit(__doc__)
