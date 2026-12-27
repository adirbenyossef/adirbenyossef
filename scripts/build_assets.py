"""Rebuild everything in assets/ for the profile README.

GitHub blocks web fonts in README images, so the Poppins text is drawn as paths.
To change the headline or a button, edit the constants below and run:

    pip install fonttools pillow
    node scripts/record_face.js <abagraph>/static/public <fonts dir> <frames dir>
    python scripts/build_assets.py --fonts <fonts dir> --frames <frames dir>

The fonts dir holds Poppins-Bold.ttf and Poppins-SemiBold.ttf, from
https://github.com/google/fonts/tree/main/ofl/poppins
Leave out --frames to keep the face clips as they are.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets"
THEMES = {
    "light": dict(ink="#111", on_ink="#fff", mark="#cfe8ff"),
    "dark": dict(ink="#f0f6fc", on_ink="#0d1117", mark="#1b4d7e"),
}
HEADLINE = ["Hi, I'm Ash.", "I make AI simple."]
MARKED = "simple"
BUTTONS = {
    "call": ("Book a 30 min call", True),
    "email": ("Email me", False),
    "linkedin": ("LinkedIn", False),
}
FPS = 15  # same as record_face.js


class Type:
    """One font weight: measures text and draws it as SVG path data."""

    def __init__(self, path):
        self.font = TTFont(path)
        self.glyphs, self.cmap = self.font.getGlyphSet(), self.font.getBestCmap()
        self.upm = self.font["head"].unitsPerEm

    def draw(self, text, x, y, size, track=0.0):
        """Return (path data, x where the text ends)."""
        scale, pen = size / self.upm, SVGPathPen(self.glyphs, ntos=lambda n: f"{n:.1f}".rstrip("0").rstrip("."))
        for char in text:
            glyph = self.glyphs[self.cmap[ord(char)]]
            glyph.draw(TransformPen(pen, (scale, 0, 0, -scale, x, y)))
            x += glyph.width * scale + track * size
        return pen.getCommands(), x

    def width(self, text, size, track=0.0):
        return self.draw(text, 0, 0, size, track)[1]


def svg(name, width, height, title, body):
    (OUT / name).write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img"><title>{title}</title>{body}</svg>\n'
    )


def hero(theme, c, bold):
    size, lead, track, view, body = 58, 68, -0.02, 520, ""
    for i, line in enumerate(HEADLINE):
        y, left = 54 + i * lead, (view - bold.width(line, size, track)) / 2
        if MARKED in line:
            start = left + bold.width(line[: line.index(MARKED)], size, track)
            width = bold.width(MARKED, size, track)
            body += f'<rect x="{start - 3:.0f}" y="{y - 23}" width="{width + 5:.0f}" height="26" fill="{c["mark"]}"/>'
        body += f'<path fill="{c["ink"]}" d="{bold.draw(line, left, y, size, track)[0]}"/>'
    svg(f"hero-{theme}.svg", view, 142, " ".join(HEADLINE), body)


def buttons(theme, c, semi):
    for name, (label, solid) in BUTTONS.items():
        text = semi.width(label, 17)
        width = round(text + 52)
        fill = c["ink"] if solid else "none"
        ink = c["on_ink"] if solid else c["ink"]
        body = (
            f'<rect x="1" y="1" width="{width - 2}" height="46" rx="23" fill="{fill}" stroke="{c["ink"]}" stroke-width="2"/>'
            f'<path fill="{ink}" d="{semi.draw(label, (width - text) / 2, 30, 17)[0]}"/>'
        )
        svg(f"btn-{name}-{theme}.svg", width, 48, label, body)


def clip(folder):
    """One recorded gesture as a looping animation, plus a still for people who turn motion off."""
    frames = [Image.open(f).convert("RGBA") for f in sorted(folder.glob("*.png"))]
    if folder.name != "hero":  # small clips have no speech bubble, so trim the empty space
        frames = [f.crop((48, 48, 560, 592)).resize((320, 340), Image.LANCZOS) for f in frames]
    still = frames[0 if folder.name == "hero" else len(frames) // 2]
    still.save(OUT / f"face-{folder.name}-still.webp", quality=86, method=6)
    frames[0].save(
        OUT / f"face-{folder.name}.webp", save_all=True, append_images=frames[1:], loop=0,
        duration=round(1000 / FPS), quality=74, method=4,
    )


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--fonts", type=Path, required=True)
    args.add_argument("--frames", type=Path)
    args = args.parse_args()
    OUT.mkdir(exist_ok=True)
    bold, semi = (Type(args.fonts / f"Poppins-{w}.ttf") for w in ("Bold", "SemiBold"))
    for theme, colors in THEMES.items():
        hero(theme, colors, bold)
        buttons(theme, colors, semi)
    if args.frames:
        with ProcessPoolExecutor() as pool:
            list(pool.map(clip, sorted(d for d in args.frames.iterdir() if d.is_dir())))


if __name__ == "__main__":
    main()
