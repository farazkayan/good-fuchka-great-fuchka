"""Build the service counter and its seasonal decorations.

- The stone top, ribbed front and tabletop centrepieces are drawn here as SVG.
- The garlands come from the painted masters, which are never modified.

SVGs are rendered with an installed Edge or Chrome. Needs Pillow.
"""
import math
import random
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ASSETS = Path(__file__).resolve().parent.parent / "public/assets"
OUT = ASSETS / "counter"
GARLANDS = ASSETS / "restaurant/decorations/seasonal"
SCALE = 2  # matches RENDER_SCALE
WIDTH = 1280
WORKTOP_HEIGHT = 92
FRONT_HEIGHT = 68
GARLAND_HEIGHT = 78
INK = "#4d2427"

BROWSERS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]


def render_all(drawings):
    """Render [(file name, svg body, width, height)] stacked on one page, in one browser run."""
    browser = next((b for b in BROWSERS if Path(b).exists()), None) or next(
        filter(None, map(shutil.which, ("google-chrome", "chromium", "msedge"))), None
    )
    if not browser:
        raise SystemExit("Edge or Chrome is needed to render the counter art.")
    page_height = sum(height for *_, height in drawings)
    svgs = "".join(
        f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>' for _, body, w, h in drawings
    )
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        page, shot = Path(tmp, "a.html"), Path(tmp, "a.png")
        page.write_text(
            f"<!doctype html><meta charset=utf8><style>*{{margin:0}}svg{{display:block}}</style>{svgs}", encoding="utf8"
        )
        subprocess.run(
            [browser, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
             "--disable-extensions", "--disable-background-networking", f"--user-data-dir={Path(tmp, 'profile')}",
             "--default-background-color=00000000", f"--force-device-scale-factor={SCALE}",
             # Headless windows lose some height to a hidden title bar
             f"--window-size={WIDTH},{page_height + 200}", f"--screenshot={shot}", page.as_uri()],
            check=True, capture_output=True, timeout=60,
        )
        sheet = Image.open(shot).convert("RGBA")
    y = 0
    for name, _, w, h in drawings:
        save(sheet.crop((0, y * SCALE, w * SCALE, (y + h) * SCALE)), name)
        y += h


def save(image, name, quality=88):
    target = OUT / name
    image.save(target, "WEBP", quality=quality, alpha_quality=100, method=4)
    print(f"{name}: {image.size} {target.stat().st_size // 1024} KB")


# --- Counter -----------------------------------------------------------------

def worktop():
    rng = random.Random(7)
    lip = 74
    chips = []
    for _ in range(620):
        depth = rng.random()  # 0 = back edge, 1 = front edge
        x, y = rng.uniform(0, WIDTH), 4 + depth * (lip - 6)
        r = rng.choice([1.3, 1.7, 2.2, 3.2, 4.4]) * (0.55 + 0.55 * depth)
        points = " ".join(
            f"{x + math.cos(a) * r * rng.uniform(.7, 1.3):.1f},{y + math.sin(a) * r * .5 * rng.uniform(.7, 1.3):.1f}"
            for a in [i * math.tau / 6 for i in range(6)]
        )
        color = rng.choice(["#c98f73", "#d9b38c", "#8fb0a8", "#b9aca0", "#e7cfae", "#a8b8b4", "#d8a48c"])
        chips.append(f'<polygon points="{points}" fill="{color}" opacity="{rng.uniform(.5, .85):.2f}"/>')
    sheen = "".join(
        f'<polygon points="{x},3 {x + w},3 {x + w - 46},{lip} {x - 46},{lip}" fill="#fff" opacity=".26"/>'
        for x, w in [(236, 74), (326, 18), (742, 120), (882, 26), (1120, 54)]
    )
    return f"""
    <defs>
      <linearGradient id="top" x2="0" y2="1"><stop stop-color="#e3d8ca"/><stop offset=".45" stop-color="#f3ebdf"/><stop offset="1" stop-color="#fbf6ec"/></linearGradient>
      <linearGradient id="lip" x2="0" y2="1"><stop stop-color="#fffdf7"/><stop offset=".3" stop-color="#ece1d2"/><stop offset="1" stop-color="#cbbba9"/></linearGradient>
      <linearGradient id="brass" x2="0" y2="1"><stop stop-color="#f9dd97"/><stop offset=".5" stop-color="#d9a548"/><stop offset="1" stop-color="#a87429"/></linearGradient>
    </defs>
    <rect width="{WIDTH}" height="{lip}" fill="url(#top)"/>{''.join(chips)}{sheen}
    <rect y="{lip}" width="{WIDTH}" height="12" fill="url(#lip)"/>
    <rect y="{lip - 1}" width="{WIDTH}" height="1.6" fill="#fff" opacity=".9"/>
    <rect y="{lip + 12}" width="{WIDTH}" height="4.4" fill="url(#brass)"/>
    <rect width="{WIDTH}" height="2.6" fill="{INK}"/>
    <rect y="{lip + 11}" width="{WIDTH}" height="1.4" fill="{INK}" opacity=".55"/>
    <rect y="{lip + 16.2}" width="{WIDTH}" height="1.8" fill="{INK}"/>"""


def front():
    ribs = "".join(f'<rect x="{x}" width="16" height="{FRONT_HEIGHT}" fill="url(#rib)"/>' for x in range(0, WIDTH, 16))
    pools = "".join(f'<ellipse cx="{x}" cy="4" rx="125" ry="46" fill="url(#glow)"/>' for x in range(107, WIDTH, 213))
    return f"""
    <defs>
      <linearGradient id="rib"><stop stop-color="#173f47"/><stop offset=".22" stop-color="#2c6770"/><stop offset=".5" stop-color="#3d808a"/><stop offset=".8" stop-color="#2a626b"/><stop offset="1" stop-color="#143a42"/></linearGradient>
      <radialGradient id="glow"><stop stop-color="#ffdf9a" stop-opacity=".62"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0"/></radialGradient>
      <linearGradient id="fall" x2="0" y2="1"><stop offset=".45" stop-color="#0d2a31" stop-opacity="0"/><stop offset="1" stop-color="#0d2a31" stop-opacity=".5"/></linearGradient>
    </defs>{ribs}{pools}<rect width="{WIDTH}" height="{FRONT_HEIGHT}" fill="url(#fall)"/>"""


def garland(master, name, swags, brighten=1.0, lights=False):
    art = Image.open(GARLANDS / master).convert("RGBA")
    art = art.crop(art.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox())
    strip = Image.new("RGBA", (WIDTH * SCALE, GARLAND_HEIGHT * SCALE))
    step = strip.width / swags
    width = round(step * 0.9)  # gaps let the ribbed front show between swags
    swag = art.resize((width, round(art.height * width / art.width)), Image.LANCZOS)
    if brighten != 1.0:
        alpha = swag.getchannel("A")
        swag = ImageEnhance.Brightness(swag.convert("RGB")).enhance(brighten).convert("RGBA")
        swag.putalpha(alpha)
    if lights:
        swag = add_fairy_lights(swag)
    for i in range(swags):
        piece = swag.transpose(Image.FLIP_LEFT_RIGHT) if i % 2 else swag
        layer = Image.new("RGBA", strip.size)
        layer.paste(piece, (round((i + 0.5) * step - width / 2), 2))
        shade = Image.new("RGBA", strip.size, (9, 28, 34, 0))
        shade.putalpha(ImageChops.offset(layer.getchannel("A"), 3, 5).filter(ImageFilter.GaussianBlur(4)).point(lambda a: a * 0.6))
        strip = Image.alpha_composite(Image.alpha_composite(strip, shade), layer)
    save(strip, name)


def add_fairy_lights(swag):
    out = swag
    count = 11
    for i in range(count):
        x = round(swag.width * (i + 0.8) / (count + 0.6))
        column = swag.getchannel("A").crop((x - 3, 0, x + 4, swag.height)).point(lambda a: 255 if a > 90 else 0).getbbox()
        if not column:
            continue
        y = round(column[1] + (column[3] - column[1]) * (0.35 if i % 2 else 0.68))
        for radius, color in [(17, (255, 206, 110, 70)), (10, (255, 218, 130, 130)), (5.5, (255, 246, 205, 255))]:
            dot = Image.new("RGBA", swag.size, color[:3] + (0,))
            ImageDraw.Draw(dot).ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)
            out = Image.alpha_composite(out, dot)
    return out


# --- Seasonal centrepieces (320 x 240, standing on y = 226) --------------------

def path(d, fill="none", width=3.4, stroke=INK, extra=""):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round" {extra}/>'


def ellipse(cx, cy, rx, ry, fill, width=3.4, extra=""):
    line = f'stroke="{INK}" stroke-width="{width}"' if width else ""
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}" {line} {extra}/>'


def shadow(cx, rx):
    return f'<ellipse cx="{cx}" cy="225" rx="{rx}" ry="9" fill="#5a3a30" opacity=".26"/>'


def leaf(x, y, angle, size, fill):
    return (f'<g transform="translate({x} {y}) rotate({angle}) scale({size})">'
            + path("M0 0C8-12 26-13 38 0C26 12 8 11 0 0Z", fill, 3 / size)
            + path("M5 0H27", width=1.6 / size, extra='opacity=".5"') + "</g>")


def blossom(x, y, r, turn=0, petal="#fbc9d2"):
    petals = "".join(
        f'<ellipse cx="0" cy="{-r * .62:.1f}" rx="{r * .47:.1f}" ry="{r * .56:.1f}" transform="rotate({turn + i * 72})" '
        f'fill="{petal}" stroke="{INK}" stroke-width="2.4"/>' for i in range(5))
    return (f'<g transform="translate({x} {y})">{petals}<circle r="{r * .42:.1f}" fill="{petal}"/>'
            f'<circle r="{r * .24:.1f}" fill="#e2647c"/><circle r="{r * .1:.1f}" fill="#ffe39a"/></g>')


def spring():
    stems = [("M104 150C100 110 78 82 46 58", 5), ("M106 150C108 100 116 62 124 24", 5), ("M108 150C122 112 146 92 176 78", 5),
             ("M80 90C70 88 56 92 42 98", 4), ("M116 66C102 54 92 44 88 30", 4)]
    out = shadow(106, 56) + shadow(250, 44)
    for d, w in stems:
        out += path(d, width=w + 3.4) + path(d, width=w - .6, stroke="#9a6243")
    out += leaf(86, 98, 160, .62, "#9cc47f") + leaf(120, 74, -20, .66, "#8bb872") + leaf(136, 102, 35, .6, "#9cc47f") + leaf(108, 50, 200, .5, "#a9cf8c")
    for x, y, r, t in [(46, 58, 19, 0), (72, 74, 16, 30), (40, 99, 15, 12), (124, 26, 20, 20), (88, 32, 15, 40), (112, 58, 16, 8),
                       (176, 78, 19, 25), (148, 90, 16, 50), (100, 92, 15, 5), (128, 118, 15, 33)]:
        out += blossom(x, y, r, t, "#fbc9d2" if t % 2 == 0 else "#fff0ee")
    out += path("M84 136C84 156 58 166 58 192C58 214 76 226 106 226C136 226 154 214 154 192C154 166 128 156 128 136Z", "#f7efe2")
    out += path("M59 190C80 200 132 200 153 190C154 214 136 224 106 224C76 224 58 214 59 190Z", "#9cbfa9", 0, "none")
    out += path("M59 190C80 200 132 200 153 190", width=2.4) + path("M74 176C78 168 86 162 90 154", width=5, stroke="#fff")
    out += ellipse(106, 136, 22, 6, "#d9cbb8")
    for x, top, c, lean in [(228, 112, "#f08aa0", -8), (250, 92, "#fbd06b", 0), (272, 114, "#f3a5b4", 9)]:
        out += path(f"M250 186C{250 + lean * .4} 160 {x} 150 {x} {top + 26}", width=7) + path(f"M250 186C{250 + lean * .4} 160 {x} 150 {x} {top + 26}", width=3, stroke="#7fae68")
        out += path(f"M{x - 15} {top + 2}C{x - 18} {top + 24} {x - 9} {top + 34} {x} {top + 34}C{x + 9} {top + 34} {x + 18} {top + 24} {x + 15} {top + 2}L{x + 7} {top + 10}L{x} {top - 4}L{x - 7} {top + 10}Z", c)
        out += path(f"M{x - 7} {top + 11}C{x - 8} {top + 20} {x - 5} {top + 26} {x - 3} {top + 28}", width=2, extra='opacity=".5"')
    out += path("M240 188C222 176 214 160 216 144C232 152 244 168 246 188Z", "#8bb872") + path("M260 188C278 176 288 160 285 146C270 152 258 168 256 188Z", "#9cc47f")
    out += path("M218 186H282L274 220Q273 226 266 226H234Q227 226 226 220Z", "#e79a80") + path("M213 178H287V192H213Z", "#f2b299") + path("M231 200L234 216", width=4.5, stroke="#f9cdb9")
    return out


def citrus(x, y, r, rind="#f7c63f", flesh="#ffe88c"):
    spokes = "".join(f'<path d="M0 0L{math.cos(i * math.tau / 8) * r * .7:.1f} {math.sin(i * math.tau / 8) * r * .7:.1f}" stroke="#fffbe0" stroke-width="2.2"/>' for i in range(8))
    return (f'<g transform="translate({x} {y})"><circle r="{r}" fill="{rind}" stroke="{INK}" stroke-width="2.8"/>'
            f'<circle r="{r * .82:.1f}" fill="#fff8d8"/><circle r="{r * .7:.1f}" fill="{flesh}"/>{spokes}</g>')


def mango(x, y, angle, light="#f9b63e", blush="#ec7348"):
    return (f'<g transform="translate({x} {y}) rotate({angle})">'
            + path("M-26 4C-28-14-10-24 8-20C26-16 34-2 28 10C22 22 4 24-10 20C-20 18-25 13-26 4Z", light)
            + f'<path d="M-22 0C-22-12-8-20 6-17C-4-10-14-2-16 12C-20 9-22 5-22 0Z" fill="{blush}" opacity=".75"/>'
            + path("M10-12C16-10 21-6 22-1", width=4, stroke="#ffe3a0") + path("M9-20C10-25 13-28 17-29", width=3.4) + "</g>")


def summer():
    out = shadow(104, 56) + shadow(246, 60)
    out += path("M146 108C188 98 194 186 144 188", width=16) + path("M146 108C188 98 194 186 144 188", width=9, stroke="#d8eff0")
    out += path("M62 76L70 214Q71 226 84 226H128Q141 226 142 214L150 76L166 66L148 70H70Z", "#e4f5f4")
    out += path("M66 116L72 212Q73 222 84 222H128Q139 222 140 212L146 116C126 124 86 108 66 116Z", "#fbd65c", 0, "none")
    out += path("M66 116C86 108 126 124 146 116", width=2.4)
    out += path("M84 128L104 122L112 140L92 147Z", "#fff6c9", 2, "#e8b93a") + path("M116 162L134 156L138 174L122 180Z", "#fff6c9", 2, "#e8b93a")
    out += citrus(94, 176, 19) + citrus(124, 142, 15) + citrus(114, 206, 13, "#f49b3c", "#ffc56e")
    out += path("M76 92L82 196", width=5, stroke="#fff", extra='opacity=".85"')
    out += leaf(96, 78, -118, .85, "#7fb56c") + leaf(104, 76, -68, .95, "#93c57c") + leaf(108, 80, -25, .7, "#7fb56c")
    out += path("M122 112L150 22", width=10) + path("M122 112L150 22", width=5, stroke="#f0806a") + path("M126 99L130 86M134 73L138 60M142 47L146 34", width=5, stroke="#fff3e6")
    out += citrus(148, 76, 17)
    out += mango(222, 150, -14) + mango(270, 148, 12, "#f6c64a", "#e88443") + mango(246, 130, -4, "#fbc04a", "#e5633f")
    out += leaf(262, 104, -28, .85, "#7fb56c") + leaf(258, 104, 205, .6, "#93c57c")
    out += path("M188 158H304C302 194 282 212 262 216V226H230V216C210 212 190 194 188 158Z", "#3f93a0")
    out += path("M191 172C230 180 262 180 301 172", width=6, stroke="#f7efe2") + path("M204 190C208 198 214 203 220 206", width=4.5, stroke="#8fcdd2")
    out += path("M184 152H308V164H184Z", "#57acb6")
    return out


def plume(x0, y0, x1, y1, seed):
    """One feathery kash flower, the white grass of a Bengali autumn."""
    rng = random.Random(seed)
    dx, dy = x1 - x0, y1 - y0
    length = math.hypot(dx, dy)
    ux, uy = dx / length, dy / length
    out = path(f"M{x0} {y0}L{x1} {y1}", width=5.6) + path(f"M{x0} {y0}L{x1} {y1}", width=2.4, stroke="#c9a86a")
    tx, ty = x1, y1
    bx, by = x1 - ux * 74, y1 - uy * 74
    nx, ny = -uy, ux
    out += path(f"M{bx:.0f} {by:.0f}C{bx + nx * 20 + ux * 14:.0f} {by + ny * 20 + uy * 14:.0f} {tx + nx * 13 - ux * 16:.0f} {ty + ny * 13 - uy * 16:.0f} {tx + ux * 8:.0f} {ty + uy * 8:.0f}"
                f"C{tx - nx * 13 - ux * 16:.0f} {ty - ny * 13 - uy * 16:.0f} {bx - nx * 20 + ux * 14:.0f} {by - ny * 20 + uy * 14:.0f} {bx:.0f} {by:.0f}Z", "#fbf1dd", 3)
    for i in range(11):
        t = 8 + i * 5.6
        side = 1 if i % 2 else -1
        px, py = bx + ux * t, by + uy * t
        reach = rng.uniform(6, 10)
        out += path(f"M{px:.1f} {py:.1f}L{px + nx * side * reach + ux * 9:.1f} {py + ny * side * reach + uy * 9:.1f}", width=1.8, stroke="#c9ae85")
    return out


def pumpkin(x, base, w, h, color, shade, rib):
    cy = base - h / 2
    return (path(f"M{x - 3} {base - h + 6}C{x - 5} {base - h - 8} {x + 2} {base - h - 16} {x + 12} {base - h - 18}", width=11)
            + path(f"M{x - 3} {base - h + 6}C{x - 5} {base - h - 8} {x + 2} {base - h - 16} {x + 12} {base - h - 18}", width=5, stroke="#8a9a56")
            + ellipse(x - w * .28, cy, w * .24, h * .46, shade) + ellipse(x + w * .28, cy, w * .24, h * .46, shade)
            + ellipse(x - w * .14, cy, w * .22, h * .49, color) + ellipse(x + w * .14, cy, w * .22, h * .49, color)
            + ellipse(x, cy, w * .17, h / 2, rib)
            + path(f"M{x - w * .36:.0f} {cy - h * .12:.0f}C{x - w * .35:.0f} {cy - h * .24:.0f} {x - w * .3:.0f} {cy - h * .3:.0f} {x - w * .26:.0f} {cy - h * .32:.0f}", width=4, stroke="#fff", extra='opacity=".55"'))


def maple(x, y, angle, size, fill):
    return (f'<g transform="translate({x} {y}) rotate({angle}) scale({size})">'
            + path("M0 20L-3 9L-17 13L-13 4L-24-5L-15-8L-16-18L-6-13L0-27L6-13L16-18L15-8L24-5L13 4L17 13L3 9Z", fill, 2.8 / size)
            + path("M0 9V-14M0 2L-10-4M0 2L10-4", width=1.5 / size, extra='opacity=".45"') + "</g>")


def autumn():
    out = shadow(98, 52) + shadow(226, 60) + shadow(290, 30)
    out += plume(98, 150, 44, 48, 1) + plume(98, 150, 152, 40, 2) + plume(98, 150, 98, 14, 3)
    out += maple(62, 122, -40, 1.05, "#e2783a") + maple(136, 118, 36, 1.1, "#d1503a") + maple(100, 112, 4, 1.05, "#f0a63c")
    out += path("M80 134H118V152C142 162 148 180 144 198C141 216 126 226 99 226C72 226 57 216 54 198C50 180 56 162 80 152Z", "#34507a")
    out += path("M52 184C76 194 122 194 146 184", width=7, stroke="#e6b45a") + path("M68 176C72 168 78 164 84 161", width=5, stroke="#7f9cc4")
    out += ellipse(99, 135, 19, 5, "#263a5a")
    out += pumpkin(222, 226, 112, 82, "#ec8a3c", "#cf6b2c", "#f59d4f") + pumpkin(289, 227, 58, 44, "#f5e6c8", "#dcc49c", "#fdf3dc")
    out += maple(180, 218, -70, .8, "#d1503a")
    return out


def winter():
    out = shadow(100, 48) + shadow(240, 50)
    out += path("M92 176H110V200H92Z", "#8a5a3c")
    for y, w, c in [(182, 116, "#2f6b4f"), (142, 96, "#3a7d5c"), (102, 72, "#46906a")]:
        t = y - 62
        out += path(f"M101 {t}C{101 + w * .2:.0f} {y - 26} {101 + w * .36:.0f} {y - 10} {101 + w / 2:.0f} {y}Q{101 + w * .37:.0f} {y + 9} {101 + w * .25:.0f} {y + 1}Q{101 + w * .12:.0f} {y + 11} 101 {y + 2}"
                    f"Q{101 - w * .12:.0f} {y + 11} {101 - w * .25:.0f} {y + 1}Q{101 - w * .37:.0f} {y + 9} {101 - w / 2:.0f} {y}C{101 - w * .36:.0f} {y - 10} {101 - w * .2:.0f} {y - 26} 101 {t}Z", c)
        out += path(f"M{101 - w * .4:.0f} {y - 5}C{101 - w * .28:.0f} {y - 14} {101 - w * .2:.0f} {y - 24} {101 - w * .13:.0f} {y - 36}", width=5, stroke="#f4fafa")
    for x, y, c in [(76, 172, "#e25647"), (104, 160, "#f7c653"), (130, 174, "#e25647"), (84, 134, "#f7c653"), (116, 130, "#e25647"), (100, 94, "#f7c653")]:
        out += f'<circle cx="{x}" cy="{y}" r="11" fill="{c}" opacity=".25"/>' + ellipse(x, y, 6, 6, c, 2.4)
    star = " ".join(f"{101 + math.sin(i * math.pi / 5) * (17 if i % 2 == 0 else 7.5):.1f},{36 - math.cos(i * math.pi / 5) * (17 if i % 2 == 0 else 7.5):.1f}" for i in range(10))
    out += f'<polygon points="{star}" fill="#f9cf5c" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
    out += path("M72 194H130L123 219Q121 226 114 226H88Q81 226 79 219Z", "#c94f43") + path("M68 188H134V201H68Z", "#f7efe2")
    out += '<defs><radialGradient id="flame"><stop stop-color="#ffe7a3" stop-opacity=".95"/><stop offset="1" stop-color="#ffc766" stop-opacity="0"/></radialGradient></defs>'
    out += path("M222 96C222 64 258 64 258 96", width=9) + path("M222 96C222 64 258 64 258 96", width=3.4, stroke="#e6b45a")
    out += path("M204 124L222 98H258L276 124Z", "#2f4a63") + path("M206 124H274V212H206Z", "#fdeec5")
    out += '<circle cx="240" cy="160" r="40" fill="url(#flame)"/>'
    out += path("M227 178H253V210H227Z", "#fff8ea") + path("M240 178V170", width=2.6)
    out += path("M240 142C250 154 250 170 240 171C230 170 230 154 240 142Z", "#f9a63c", 2.6) + path("M240 156C244 161 244 167 240 168C236 167 236 161 240 156Z", "#fff0a8", 0, "none")
    out += path("M218 126V210M262 126V210", width=2.6, extra='opacity=".6"') + path("M198 210H282V226H198Z", "#2f4a63") + path("M200 124H280", width=7, stroke="#e6b45a") + path("M196 120H284V128H196Z", "#e6b45a")
    out += leaf(212, 214, 200, .8, "#3a7d5c") + leaf(214, 214, -28, .8, "#46906a") + "".join(ellipse(x, y, 6.5, 6.5, "#e25647", 2.4) for x, y in [(206, 212), (218, 217), (209, 222)])
    return out


if __name__ == "__main__":
    render_all([
        ("counter_top_terrazzo.webp", worktop(), WIDTH, WORKTOP_HEIGHT),
        ("counter_front_teal.webp", front(), WIDTH, FRONT_HEIGHT),
        ("decor_spring.webp", spring(), 320, 240),
        ("decor_summer.webp", summer(), 320, 240),
        ("decor_autumn.webp", autumn(), 320, 240),
        ("decor_winter.webp", winter(), 320, 240),
    ])
    garland("deco_spring_blossom_garland.png", "garland_spring.webp", 5)
    garland("deco_summer_citrus_herb_garland.png", "garland_summer.webp", 7, brighten=1.12)
    garland("deco_autumn_wheat_foliage_garland.png", "garland_autumn.webp", 5)
    garland("deco_winter_evergreen_berry_garland.png", "garland_winter.webp", 5, brighten=1.3, lights=True)
