"""Draw the Session 7 gesture and posture cards as SVG illustrations.

    python tools/make_cards.py   ->  images/cards/gesture/*.svg, images/cards/posture/*.svg
"""
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "images" / "cards"

SKIN, SKIN_EDGE, SKIN_DARK = "#f4c9a6", "#c98e66", "#e8b48c"
SHIRT, SHIRT_DARK, PANTS, SHOES, HAIR = "#2f7dd1", "#1f5fa8", "#334155", "#e0342b", "#3b2a20"


def svg(body, bg):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">'
            f'<rect width="400" height="400" rx="24" fill="{bg}"/>{body}</svg>\n')


# ------------------------------------------------------------------ hands
def capsule(x1, y1, x2, y2, w, fill=SKIN, edge=SKIN_EDGE):
    """A finger: thick rounded line with an outline."""
    return (f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{edge}" stroke-width="{w + 5}" stroke-linecap="round"/>'
            f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{fill}" stroke-width="{w}" stroke-linecap="round"/>')


def curve(d, w, fill=SKIN, edge=SKIN_EDGE):
    """A bent finger along an SVG path."""
    return (f'<path d="{d}" fill="none" stroke="{edge}" stroke-width="{w + 5}" stroke-linecap="round"/>'
            f'<path d="{d}" fill="none" stroke="{fill}" stroke-width="{w}" stroke-linecap="round"/>')


def ray(x, y, ang, length):
    """Point at `length` from (x, y), ang in degrees from straight up, clockwise."""
    a = math.radians(ang)
    return x + length * math.sin(a), y - length * math.cos(a)


FINGERS = {  # base x, length, splay angle, width
    "index": (164, 100, -9, 27), "middle": (194, 112, -2, 28),
    "ring": (222, 104, 6, 27), "pinky": (248, 80, 14, 23),
}


def hand(ext, thumb="fold", extra="", rotate=0, skip=()):
    """ext: set of extended fingers. thumb: 'out', 'up', 'fold', 'across'."""
    parts = []
    # forearm + palm
    parts.append(f'<rect x="168" y="300" width="86" height="120" rx="20" fill="{SKIN}" stroke="{SKIN_EDGE}" stroke-width="5"/>')
    parts.append(f'<rect x="138" y="196" width="140" height="134" rx="46" fill="{SKIN}" stroke="{SKIN_EDGE}" stroke-width="5"/>')
    # thumb behind folded fingers when tucked
    if thumb == "out":
        tx, ty = ray(152, 292, -52, 92)
        parts.append(capsule(152, 292, tx, ty, 32))
    elif thumb == "up":
        parts.append(capsule(150, 280, 140, 168, 32))
    for name, (bx, length, ang, w) in FINGERS.items():
        if name in skip:
            continue
        if name in ext:
            ex, ey = ray(bx, 214, ang, length)
            parts.append(capsule(bx, 214, ex, ey, w))
            cx, cy = ray(bx, 214, ang, length * 0.55)
            parts.append(f'<line x1="{cx - 8:.1f}" y1="{cy:.1f}" x2="{cx + 8:.1f}" y2="{cy:.1f}" stroke="{SKIN_EDGE}" stroke-width="2.5" stroke-linecap="round" opacity=".6"/>')
        else:  # curled finger: a knuckle bump on top of the palm
            parts.append(f'<rect x="{bx - w / 2 - 1:.1f}" y="186" width="{w + 2}" height="54" rx="{w / 2:.1f}" fill="{SKIN_DARK}" stroke="{SKIN_EDGE}" stroke-width="4"/>')
            parts.append(f'<line x1="{bx - w / 2 + 5:.1f}" y1="222" x2="{bx + w / 2 - 5:.1f}" y2="222" stroke="{SKIN_EDGE}" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>')
    if thumb in ("fold", "across"):
        parts.append(capsule(150, 296, 222, 252, 30))
    parts.append(extra)
    body = "".join(parts)
    if rotate:
        body = f'<g transform="rotate({rotate} 205 270)">{body}</g>'
    return f'<g transform="translate(200,214) scale(1.06) translate(-208,-262)">{body}</g>'


def thumbs_up():
    parts = [f'<rect x="156" y="292" width="92" height="120" rx="22" fill="{SKIN}" stroke="{SKIN_EDGE}" stroke-width="5"/>',
             f'<rect x="132" y="180" width="150" height="138" rx="46" fill="{SKIN}" stroke="{SKIN_EDGE}" stroke-width="5"/>']
    parts.append(capsule(178, 222, 172, 96, 46))  # big thumb straight up
    parts.append(f'<ellipse cx="186" cy="106" rx="9" ry="15" fill="#fbe2cf" stroke="{SKIN_EDGE}" stroke-width="2.5"/>')  # nail
    for i in range(4):  # the four curled fingers wrap around the front of the fist
        y = 202 + i * 31
        parts.append(capsule(196, y, 288 - i * 4, y, 31))
        parts.append(f'<path d="M{278 - i * 4},{y - 10} q10,10 0,20" fill="none" stroke="{SKIN_EDGE}" stroke-width="2.5" opacity=".7"/>')
    return f'<g transform="translate(8,4)">{"".join(parts)}</g>'


HEART = ('<path d="M0,6 C-14,-8 -28,6 0,26 C28,6 14,-8 0,6 Z" fill="#e0342b" '
         'transform="translate({x},{y}) scale({s})"/>')

GESTURES = {
    "one": hand({"index"}),
    "two": hand({"index", "middle"}),
    "three": hand({"index", "middle", "ring"}),
    "four": hand({"index", "middle", "ring", "pinky"}),
    "five": hand({"index", "middle", "ring", "pinky"}, thumb="out"),
    "six": hand({"pinky"}, thumb="out"),
    "ok": hand({"middle", "ring", "pinky"}, thumb="none", skip={"index"},
               extra=(capsule(152, 292, 112, 228, 32)                         # thumb goes up ...
                      + capsule(166, 216, 150, 186, 27)                        # ... index comes down ...
                      + f'<circle cx="116" cy="190" r="36" fill="none" stroke="{SKIN_EDGE}" stroke-width="31"/>'
                      + f'<circle cx="116" cy="190" r="36" fill="none" stroke="{SKIN}" stroke-width="25"/>'
                      + f'<path d="M84,214 L100,226" stroke="{SKIN_EDGE}" stroke-width="3" stroke-linecap="round"/>')),  # tips touch
    "thumb-up": None,  # drawn by thumbs_up() below
    "fist": hand(set(), thumb="across"),
    "gun": hand({"index"}, thumb="out", rotate=90),
    "ily": hand({"index", "pinky"}, thumb="out"),
    "hand-heart": hand(set(), thumb="none",
                       extra=(capsule(166, 230, 214, 150, 27) + capsule(150, 300, 222, 156, 30)
                              + HEART.format(x=250, y=96, s=1.6))),
}


# ------------------------------------------------------------------ people
def limb(x, y, a, length, side):
    """a: degrees from straight down, turning outward (side = -1 viewer-left, +1 viewer-right)."""
    r = math.radians(a)
    return x + side * length * math.sin(r), y + length * math.cos(r)


def line(p, q, color, w):
    return (f'<line x1="{p[0]:.1f}" y1="{p[1]:.1f}" x2="{q[0]:.1f}" y2="{q[1]:.1f}" '
            f'stroke="{color}" stroke-width="{w}" stroke-linecap="round"/>')


def person(arms, legs=((4, 0), (4, 0)), hands=None):
    """Front view. arms/legs: ((upper, lower) right side, (upper, lower) left side) in degrees.
    Viewer-left is the person's RIGHT side."""
    neck, hip = (200, 146), (200, 236)
    sh = {-1: (172, 154), 1: (228, 154)}
    hp = {-1: (184, 238), 1: (216, 238)}
    out = []
    # legs
    for side, (ua, la) in zip((-1, 1), legs):
        k = limb(*hp[side], ua, 66, side)
        f = limb(*k, la, 64, side)
        out.append(line(hp[side], k, PANTS, 22) + line(k, f, PANTS, 20))
        out.append(f'<ellipse cx="{f[0] + side * 6:.1f}" cy="{f[1] + 6:.1f}" rx="15" ry="8" fill="{SHOES}"/>')
    # torso
    out.append(f'<path d="M168,150 Q200,138 232,150 L222,244 Q200,250 178,244 Z" fill="{SHIRT}"/>')
    out.append(f'<rect x="178" y="232" width="44" height="16" rx="6" fill="{PANTS}"/>')
    # arms
    for i, (side, (ua, la)) in enumerate(zip((-1, 1), arms)):
        e = limb(*sh[side], ua, 52, side)
        w = hands[i] if hands else limb(*e, la, 48, side)
        out.append(line(sh[side], e, SHIRT_DARK, 17) + line(e, w, SKIN, 13))
        out.append(f'<circle cx="{w[0]:.1f}" cy="{w[1]:.1f}" r="9" fill="{SKIN}"/>')
    # neck + head
    out.append(line(neck, (200, 132), SKIN, 14))
    out.append(f'<circle cx="200" cy="108" r="26" fill="{SKIN}"/>')
    out.append(f'<path d="M174,104 Q176,78 200,78 Q226,78 226,104 Q214,92 200,94 Q186,92 174,104 Z" fill="{HAIR}"/>')
    out.append('<circle cx="191" cy="110" r="2.6" fill="#1f2a37"/><circle cx="209" cy="110" r="2.6" fill="#1f2a37"/>')
    out.append('<path d="M193,120 Q200,125 207,120" fill="none" stroke="#1f2a37" stroke-width="2" stroke-linecap="round"/>')
    return f'<g transform="translate(0,4)">{"".join(out)}</g>'


def floor(y=352):
    return f'<line x1="40" y1="{y}" x2="360" y2="{y}" stroke="#c7d2e0" stroke-width="4" stroke-linecap="round"/>'


def side_person(parts):
    """Side view helper for sitting / lying: list of (p, q, color, width) segments + head center."""
    head, segs = parts
    out = [line(p, q, c, w) for p, q, c, w in segs]
    hx, hy = head
    out.append(f'<circle cx="{hx}" cy="{hy}" r="25" fill="{SKIN}"/>')
    out.append(f'<path d="M{hx - 25},{hy - 2} Q{hx - 22},{hy - 28} {hx + 2},{hy - 27} Q{hx + 20},{hy - 26} {hx + 24},{hy - 8} '
               f'Q{hx + 6},{hy - 14} {hx - 25},{hy - 2} Z" fill="{HAIR}"/>')
    out.append(f'<circle cx="{hx + 12}" cy="{hy + 2}" r="2.6" fill="#1f2a37"/>')
    return "".join(out)


def sit_down():
    stool = ('<rect x="150" y="238" width="96" height="14" rx="7" fill="#64748b"/>'
             '<line x1="198" y1="252" x2="198" y2="330" stroke="#64748b" stroke-width="8"/>'
             '<line x1="160" y1="342" x2="236" y2="342" stroke="#64748b" stroke-width="8" stroke-linecap="round"/>')
    body = side_person(((200, 108), [
        ((196, 232), (290, 232), PANTS, 24),        # thigh
        ((290, 232), (294, 330), PANTS, 21),        # shin
        ((196, 150), (196, 236), SHIRT, 40),        # torso
        ((198, 160), (226, 212), SHIRT_DARK, 16),   # upper arm
        ((226, 212), (272, 222), SKIN, 13),         # forearm on lap
        ((200, 134), (200, 146), SKIN, 14),         # neck
    ]))
    shoe = f'<ellipse cx="304" cy="336" rx="18" ry="8" fill="{SHOES}"/>'
    return stool + floor() + body + shoe


def lie_down():
    body = side_person(((92, 290), [
        ((140, 300), (230, 300), SHIRT, 40),
        ((228, 304), (300, 306), PANTS, 24), ((300, 306), (352, 308), PANTS, 21),
        ((150, 312), (210, 318), SHIRT_DARK, 15), ((210, 318), (250, 318), SKIN, 12),
        ((116, 298), (140, 299), SKIN, 14),
    ]))
    shoe = f'<ellipse cx="362" cy="300" rx="8" ry="15" fill="{SHOES}"/>'
    return floor(330) + body + shoe


def lie_sideways():
    body = side_person(((118, 222), [
        ((150, 250), (236, 296), SHIRT, 40),                                    # torso, leaning back
        ((234, 300), (300, 316), PANTS, 24), ((300, 316), (350, 320), PANTS, 21),
        ((160, 262), (156, 314), SHIRT_DARK, 15), ((156, 314), (196, 322), SKIN, 12),  # elbow on the floor
        ((168, 252), (210, 214), SHIRT_DARK, 15), ((210, 214), (232, 170), SKIN, 12),  # other arm waving
        ((138, 238), (152, 248), SKIN, 14),
    ]))
    shoe = f'<ellipse cx="360" cy="314" rx="8" ry="15" fill="{SHOES}"/>'
    return floor(334) + body + shoe


DOWN = (6, 4)
POSTURES = {
    "stand-upright": person((DOWN, DOWN)),
    "raise-left-arm": person((DOWN, (168, 174))),
    "raise-right-arm": person(((168, 174), DOWN)),
    "raise-both-arms": person(((146, 154), (146, 154))),
    "t-pose": person(((90, 90), (90, 90))),
    "starfish-pose": person(((118, 122), (118, 122)), legs=((22, 22), (22, 22))),
    "hand-heart": person(((136, 0), (136, 0)), hands=[(193, 52), (207, 52)]),
    "turn-left": person((DOWN, (90, 90))),
    "turn-right": person(((90, 90), DOWN)),
    "sit-down": sit_down(),
    "lie-down": lie_down(),
    "lie-sideways": lie_sideways(),
}


# ------------------------------------------------------------------ OCR words
OCR_WORDS = ["GO", "STOP", "LEFT", "RIGHT", "HELLO", "ROBOT", "CAT", "SUN", "STAR", "BOOK"]


def word_card(word):
    size = min(160, int(520 / max(len(word), 1)))
    fit = ' textLength="330" lengthAdjust="spacingAndGlyphs"' if len(word) >= 4 else ''
    return (f'<text x="200" y="{200 + size * 0.36:.0f}" text-anchor="middle" font-family="Arial Black, Arial, Helvetica, sans-serif" '
            f'font-weight="900" font-size="{size}" fill="#111827"{fit}>{word}</text>')


def main():
    GESTURES["thumb-up"] = thumbs_up()
    sets = (("gesture", GESTURES, "#eefaf2"), ("posture", POSTURES, "#eef4ff"),
            ("ocr", {w.lower(): word_card(w) for w in OCR_WORDS}, "#ffffff"))
    for folder, items, bg in sets:
        d = ROOT / folder
        d.mkdir(parents=True, exist_ok=True)
        for old in d.glob("*.jpg"):
            old.unlink()
        for name, body in items.items():
            extra = POSTURE_FLOOR if folder == "posture" and name not in ("sit-down", "lie-down", "lie-sideways") else ""
            (d / f"{name}.svg").write_text(svg(extra + body, bg), encoding="utf-8")
        print(folder, len(items), "cards")


POSTURE_FLOOR = floor(384)

if __name__ == "__main__":
    main()
