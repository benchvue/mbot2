"""Make the Session 7 Tag cards: AprilTags, QR codes and barcodes (real, scannable codes).

    python tools/make_tags.py   ->  images/cards/tag/*.svg
Needs OpenCV with aruco (opencv-contrib) and reportlab.
"""
from pathlib import Path

import cv2
from reportlab.graphics import renderSVG
from reportlab.graphics.barcode import createBarcodeDrawing

OUT = Path(__file__).resolve().parent.parent / "images" / "cards" / "tag"

APRILTAGS = [1, 2, 3, 4, 5, 6]                     # family tag36h11
QRS = [("qr-hello", "HELLO mBot2"), ("qr-go", "GO"), ("qr-stop", "STOP")]
BARCODES = [("bar-mbot2", "Code128", "MBOT2"), ("bar-ean-1", "EAN13", "400638133393"), ("bar-ean-2", "EAN13", "590123412345")]  # EAN13: check digit added


def grid_svg(cells, size=300, quiet=1):
    """cells: 2-D list of 0/1 (1 = black). Draw on a white square with a quiet zone (in cells)."""
    n = len(cells) + 2 * quiet
    s = size / n
    off = (400 - size) / 2
    rects = []
    for r, row in enumerate(cells):
        for c, v in enumerate(row):
            if v:
                rects.append(f'<rect x="{off + (c + quiet) * s:.2f}" y="{off + (r + quiet) * s:.2f}" '
                             f'width="{s + 0.05:.2f}" height="{s + 0.05:.2f}"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" shape-rendering="crispEdges">'
            f'<rect width="400" height="400" fill="#fff"/><g fill="#000">{"".join(rects)}</g></svg>\n')


def apriltag(i):
    d = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_APRILTAG_36h11)
    img = cv2.aruco.generateImageMarker(d, i, 8, borderBits=1)     # 8x8 cells, 1 px per cell
    cells = [[1 if img[r, c] < 128 else 0 for c in range(8)] for r in range(8)]
    return grid_svg(cells, size=300, quiet=1)


def qr(text):
    m = cv2.QRCodeEncoder.create().encode(text)                    # 1 px per module, with quiet zone
    cells = [[1 if m[r, c] < 128 else 0 for c in range(m.shape[1])] for r in range(m.shape[0])]
    return grid_svg(cells, size=320, quiet=0)


def bar(kind, value):
    d = createBarcodeDrawing(kind, value=value, barHeight=140, barWidth=2.4, humanReadable=True, fontSize=22, quiet=True)
    inner = renderSVG.drawToString(d)
    inner = inner[inner.index("<svg"):]
    w, h = d.width, d.height
    scale = min(270 / w, 200 / h)   # wide white margins: scanners need a quiet zone
    x, y = (400 - w * scale) / 2, (400 - h * scale) / 2
    body = inner.split(">", 1)[1].rsplit("</svg>", 1)[0]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">'
            f'<rect width="400" height="400" fill="#fff"/>'
            f'<g transform="translate({x:.1f},{y:.1f}) scale({scale:.3f})">{body}</g></svg>\n')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for i in APRILTAGS:
        (OUT / f"apriltag-{i}.svg").write_text(apriltag(i), encoding="utf-8")
    for key, text in QRS:
        (OUT / f"{key}.svg").write_text(qr(text), encoding="utf-8")
    for key, kind, value in BARCODES:
        (OUT / f"{key}.svg").write_text(bar(kind, value), encoding="utf-8")
    print("tag cards:", len(APRILTAGS) + len(QRS) + len(BARCODES))


if __name__ == "__main__":
    main()
