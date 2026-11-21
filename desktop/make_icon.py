"""Builds the Windows ICO from the same geometric fox mark as fox.svg (stdlib only)."""
import math
import struct
import zlib
from pathlib import Path

SIZE = 256
ROOT = Path(__file__).parent / "assets"
BG = (23, 32, 51, 255)
ORANGE = (244, 123, 32, 255)
CREAM = (255, 244, 232, 255)
DARK = (32, 39, 51, 255)


def inside(x, y, points):
    result = False
    j = len(points) - 1
    for i, (xi, yi) in enumerate(points):
        xj, yj = points[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            result = not result
        j = i
    return result


def pixel(x, y):
    if min(x, y) < 12 or max(x, y) > 243:
        return (0, 0, 0, 0)
    color = BG
    if inside(x, y, [(36, 35), (100, 65), (128, 54), (156, 65), (220, 35), (203, 136), (185, 180), (128, 220), (71, 180), (53, 136)]):
        color = ORANGE
    if inside(x, y, [(60, 81), (108, 98), (128, 88), (148, 98), (196, 81), (183, 143), (160, 177), (128, 198), (96, 177), (73, 143)]):
        color = CREAM
    if inside(x, y, [(82, 109), (94, 101), (107, 109), (105, 119), (93, 115), (84, 119)]) or inside(x, y, [(149, 109), (162, 101), (174, 109), (172, 119), (161, 115), (151, 119)]):
        color = DARK
    if inside(x, y, [(116, 150), (128, 141), (140, 150), (128, 166)]):
        color = DARK
    return color


def png_bytes():
    rows = []
    for y in range(SIZE):
        row = bytearray([0])
        for x in range(SIZE):
            row.extend(pixel(x + .5, y + .5))
        rows.append(bytes(row))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", SIZE, SIZE, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")


def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    data = png_bytes()
    (ROOT / "fox.png").write_bytes(data)
    header = struct.pack("<HHH", 0, 1, 1)
    entry = struct.pack("<BBBBHHII", 0, 0, 0, 0, 1, 32, len(data), 22)
    (ROOT / "fox.ico").write_bytes(header + entry + data)


if __name__ == "__main__":
    main()
