"""Rebuild everything in assets/ for the profile README.

GitHub blocks web fonts in README images, so the Poppins text is drawn as paths.
To change a headline, button or tool, edit the constants below and run:

    pip install fonttools pillow
    python scripts/build_assets.py --site <abagraph>/static/public --fonts <dir with Poppins-*.ttf>

Poppins: https://github.com/google/fonts/tree/main/ofl/poppins
"""
import argparse
import re
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "assets"
THEMES = {
    "light": dict(ink="#111", on_ink="#fff", mute="#5f6368", mark="#cfe8ff", chip="#f0f5fa"),
    "dark": dict(ink="#f0f6fc", on_ink="#0d1117", mute="#9aa4af", mark="#1b4d7e", chip="#1b222b"),
}
HEADLINE = ["Hi, I'm Ash.", "I make AI", "simple."]
MARKED = "simple"
SUBLINE = ["Founder of Abagraph Labs.", "I build AI that runs in production."]
BUTTONS = {
    "call": ("Book a 30 min call", True),
    "email": ("Email me", False),
    "linkedin": ("LinkedIn", False),
}
TOOLS = [
    "Claude Code", "Agent SDK", "MCP servers", "Node.js", "TypeScript", "Python", "Rust",
    "LangGraph", "OpenAI", "Langfuse", "Temporal", "Datadog", "AWS", "Docker",
]
FACES = [("smile_warm", 2800), ("eyeroll", 1000), ("smirk", 1300), ("smile_warm", 2200), ("smile_big", 1700)]
BUBBLE = ("Psst.", "Pull my face \u2192")
BLUE = "#0b6bcb"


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


def hero(theme, c, bold, medium):
    size, lead, track, body = 66, 72, -0.02, ""
    for i, line in enumerate(HEADLINE):
        y = 70 + i * lead
        if MARKED in line:
            start = bold.width(line[: line.index(MARKED)], size, track)
            width = bold.width(MARKED, size, track)
            body += f'<rect x="{start:.0f}" y="{y - 27}" width="{width + 6:.0f}" height="30" fill="{c["mark"]}"/>'
        body += f'<path fill="{c["ink"]}" d="{bold.draw(line, 2, y, size, track)[0]}"/>'
    for i, line in enumerate(SUBLINE):
        body += f'<path fill="{c["mute"]}" d="{medium.draw(line, 4, 266 + i * 31, 20)[0]}"/>'
    svg(f"hero-{theme}.svg", 430, 310, " ".join(HEADLINE + SUBLINE), body)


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


def site_icons(site):
    """Tool logos already used on abagraph.com/contact, keyed by label."""
    html = (site / "contact.html").read_text()
    chips = re.findall(r'<span class="chip"><svg viewBox="0 0 24 24"[^>]*>(.*?)</svg>([^<]+)</span>', html, re.S)
    return {label.strip(): art for art, label in chips}


def marquee(theme, c, semi, icons, suffix, view):
    x, chips = 0, ""
    for tool in TOOLS:
        icon = icons.get(tool)
        left = 52 if icon else 20
        path, end = semi.draw(tool, x + left, 32, 16)
        chips += f'<rect x="{x:.0f}" width="{end + 20 - x:.0f}" height="52" rx="15" fill="{c["chip"]}"/>'
        if icon:
            chips += f'<g transform="translate({x + 19:.0f} 15) scale(.92)">{icon}</g>'
        chips += f'<path d="{path}"/>'
        x = round(end + 20) + 12
    body = (
        f"<style>.t{{animation:s {x // 22}s linear infinite}}@keyframes s{{to{{transform:translateX(-{x}px)}}}}"
        "@media(prefers-reduced-motion:reduce){.t{animation:none}}</style>"
        '<defs><linearGradient id="g"><stop offset="0" stop-color="#000"/><stop offset=".08" stop-color="#fff"/>'
        '<stop offset=".92" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>'
        f'<mask id="m"><rect width="{view}" height="52" fill="url(#g)"/></mask><g id="r" fill="{c["ink"]}">{chips}</g></defs>'
        f'<g mask="url(#m)"><g class="t"><use href="#r"/><use href="#r" x="{x}"/></g></g>'
    )
    svg(f"tools{suffix}-{theme}.svg", view, 52, "Tools: " + ", ".join(TOOLS), body)


def face(site, fonts):
    """Ash's photos from the contact page in a blue disc, with a speech bubble."""
    width, height, disc, left, top = 640, 640, 540, 20, 90
    ring = Image.new("L", (disc * 2, disc * 2))
    ImageDraw.Draw(ring).ellipse((0, 0, disc * 2 - 1, disc * 2 - 1), fill=255)
    rim, ring = (ring.resize((d, d), Image.LANCZOS) for d in (disc + 20, disc))

    bubble = Image.new("RGBA", (330, 150))
    pen = ImageDraw.Draw(bubble)
    pen.rounded_rectangle((10, 10, 320, 116), 26, fill=BLUE)
    pen.polygon([(44, 112), (92, 112), (50, 144)], fill=BLUE)
    pen.text((36, 22), BUBBLE[0], font=ImageFont.truetype(str(fonts / "Poppins-SemiBold.ttf"), 25), fill="#fff")
    text, arrow = BUBBLE[1][:-1], ImageFont.truetype(str(fonts / "Poppins-Bold.ttf"), 34)
    pen.text((36, 52), text, font=arrow, fill="#fff")
    x = 36 + pen.textlength(text, font=arrow)
    pen.line([(x, 78), (x + 26, 78)], fill="#fff", width=5)
    pen.line([(x + 15, 67), (x + 26, 78), (x + 15, 89)], fill="#fff", width=5, joint="curve")
    bubble = bubble.rotate(-4, Image.BICUBIC, expand=True)

    frames = []
    for name, _ in FACES:
        photo = Image.open(site / "contact" / "face" / f"{name}.webp").convert("RGB").resize((disc, disc), Image.LANCZOS)
        frame = Image.new("RGBA", (width, height))
        frame.paste(Image.new("RGB", rim.size, "#cfe8ff"), (left - 10, top - 10), rim)
        frame.paste(photo, (left, top), ring)
        frame.alpha_composite(bubble, (width - bubble.width, 0))
        frames.append(frame)
    frames[0].save(OUT / "ash-still.webp", quality=88, method=6)
    frames[0].save(
        OUT / "ash.webp", save_all=True, append_images=frames[1:], loop=0,
        duration=[ms for _, ms in FACES], quality=84, method=6,
    )


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--site", type=Path, required=True)
    args.add_argument("--fonts", type=Path, required=True)
    args = args.parse_args()
    OUT.mkdir(exist_ok=True)
    bold, semi, medium = (Type(args.fonts / f"Poppins-{w}.ttf") for w in ("Bold", "SemiBold", "Medium"))
    icons = site_icons(args.site)
    for theme, colors in THEMES.items():
        hero(theme, colors, bold, medium)
        buttons(theme, colors, semi)
        marquee(theme, colors, semi, icons, "", 830)
        marquee(theme, colors, semi, icons, "-narrow", 380)
    face(args.site, args.fonts)


if __name__ == "__main__":
    main()
