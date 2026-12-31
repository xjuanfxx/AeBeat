"""Draws the logo files in brand/ and copies the icons to where each app needs them. Needs fonttools."""
import math, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "brand")
LINE, WELL, TEXT = "#eef1ff", "#11111b", "#cdd6f4"
STOPS = [(0, "#fab387"), (.18, "#fab387"), (.62, "#b4befe"), (1, "#8f95e0")]


def hit(x, cy, h, w, k, n=36):
    """The shape of a hit in a waveform: a straight attack and a curved fall."""
    f = lambda u: (math.exp(-k * u) - math.exp(-k)) / (1 - math.exp(-k))
    top = [(x + w * i / n, cy - h * f(i / n)) for i in range(n + 1)]
    return "M" + "L".join("%.1f %.1f" % p for p in top + [(px, 2 * cy - py) for px, py in top[::-1]]) + "Z"


def mark(bold=False, fill="url(#hit)", line=LINE):
    px, ph, pw, gap, h, w, k, sw = (118, 184, 44, 28, 176, 280, 1.5, 30) if bold else (122, 180, 38, 24, 158, 270, 1.9, 24)
    x = px + pw / 2 + gap + sw / 2
    return (f'<path d="M{px} {256 - ph}V{256 + ph}" stroke="{line}" stroke-width="{pw}" stroke-linecap="round"/>'
            f'<path d="{hit(x, 256, h - sw / 2, w - sw, k)}" fill="{fill}" stroke="{fill}" stroke-width="{sw}" stroke-linejoin="round"/>')


def shade(x0=160, x1=420):
    return (f'<defs><linearGradient id="hit" gradientUnits="userSpaceOnUse" x1="{x0}" x2="{x1}" y1="0" y2="0">'
            + "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in STOPS) + "</linearGradient></defs>")


def svg(box, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}">{body}</svg>\n'


def icon(bold=False):
    return svg("0 0 512 512", shade() + f'<rect width="512" height="512" rx="116" fill="{WELL}"/>'
               '<rect x="3" y="3" width="506" height="506" rx="113" fill="none" stroke="#cdd6f4" stroke-opacity=".13" stroke-width="6"/>' + mark(bold))


def word(text, size, x, y, track=0):
    font = TTFont(os.path.join(ROOT, "extension", "fonts", "ArchivoExpanded-ExtraBold.otf"))
    glyphs, cmap, k, pen = font.getGlyphSet(), font.getBestCmap(), size / font["head"].unitsPerEm, SVGPathPen(font.getGlyphSet(), lambda v: "%.1f" % v)
    for ch in text:
        glyphs[cmap[ord(ch)]].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        x += glyphs[cmap[ord(ch)]].width * k + track
    return pen.getCommands(), x


def main():
    os.makedirs(OUT, exist_ok=True)
    path, end = word("AeBeat", 330, 480, 372, -6)
    files = {"icon.svg": icon(), "icon-small.svg": icon(True), "mark.svg": svg("90 60 360 392", shade() + mark()),
             "mark-white.svg": svg("90 60 360 392", mark(fill="#fff", line="#fff")),
             "logo.svg": svg(f"90 60 {end - 80:.0f} 392", shade() + mark() + f'<path fill="{TEXT}" d="{path}"/>'),
             "logo-white.svg": svg(f"90 60 {end - 80:.0f} 392", mark(fill="#fff", line="#fff") + f'<path fill="#fff" d="{path}"/>')}
    for name, text in files.items():
        with open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
    print("Logo ready in brand/")


if __name__ == "__main__":
    main()
