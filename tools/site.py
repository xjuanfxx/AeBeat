"""Arma la pagina en build/site: lo de site/ mas el panel real en panel/, para que la demo sea siempre el panel de este repo.
Uso: python tools/site.py"""
import os, re, shutil
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "build", "site")


def build(out=OUT):
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, "site"), out)
    shutil.copytree(os.path.join(ROOT, "extension"), os.path.join(out, "panel"), ignore=shutil.ignore_patterns("CSXS", "jsx"))
    with open(os.path.join(out, "index.html"), encoding="utf-8") as f:
        page = f.read()
    # cada archivo local que pide la pagina tiene que existir
    missing = [p for p in re.findall(r'(?:src|href)="(?!https?:|#|data:)([^"?#]+)', page) if not os.path.exists(os.path.join(out, p))]
    if missing:
        raise SystemExit(f"The page asks for files that don't exist: {missing}")
    return out


if __name__ == "__main__":
    print("Site ready in", os.path.normpath(build()))
