"""Arma la pagina en build/site. Uso: python tools/site.py
index.html sale en un solo archivo, con el analizador de este repo, la version de app.js y una CSP con el hash de cada bloque.
Al lado van las canciones. La pagina solo puede pedir archivos de su propio sitio."""
import base64, hashlib, os, re, shutil
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "build", "site")


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


def bare(js):
    """El analizador sin comentarios."""
    js = re.sub(r"/\*.*?\*/", "", js, flags=re.S)
    return "\n".join(l for l in (re.sub(r"(^|\s)// .*$", "", l).rstrip() for l in js.split("\n")) if l.strip())


def sha(s):
    return "'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'"


def page():
    js = read("site/page.js").strip()
    bad = re.findall(r"innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|fetch\((?!'songs/' \+ name)|XMLHttpRequest", js)
    if bad:
        raise SystemExit(f"site/page.js uses {bad}")
    html = read("site/index.html")
    for key, value in {"PAGE": js, "ANALYZER": "\n" + bare(read("extension/js/analyzer.js")) + "\n", "VERSION": re.search(r"version: '([\d.]+)'", read("extension/js/app.js"))[1]}.items():
        if "</script" in value:
            raise SystemExit(f"{key} would close its script")
        html = html.replace(f"%{key}%", value)
    if re.search(r'\sstyle="|\son\w+="', html):
        raise SystemExit("Inline styles and handlers are blocked by the CSP")
    if any('rel="noopener noreferrer"' not in a for a in re.findall(r'<a [^>]*target="_blank"[^>]*>', html)):
        raise SystemExit("A link opens a tab without noopener noreferrer")
    csp = "; ".join(["default-src 'self'", "script-src " + sha(js), "style-src https://fonts.googleapis.com " + sha(re.search(r"<style>(.*?)</style>", html, re.S)[1]), "font-src https://fonts.gstatic.com",
                     "img-src 'self' data:", "worker-src blob:", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"])
    return html.replace("%CSP%", f'<meta http-equiv="Content-Security-Policy" content="{csp}">')


def build(out=OUT):
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    shutil.copy(os.path.join(ROOT, "site", "card.png"), out)
    shutil.copytree(os.path.join(ROOT, "site", "songs"), os.path.join(out, "songs"))
    with open(os.path.join(out, "index.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(page())
    return out


if __name__ == "__main__":
    print("Site ready in", os.path.normpath(build()))
