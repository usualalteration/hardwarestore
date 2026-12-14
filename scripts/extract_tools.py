#!/usr/bin/env python3
"""Extract the 16 tool cells from public/products.png (4x4 grid).

Pure standard library: decodes the 8-bit RGB non-interlaced PNG, detects the
cell grid from background gaps, trims each cell to its content bounding box,
and writes individual PNGs plus a manifest. No external dependencies.
"""
import json
import struct
import sys
import zlib

SRC = "public/products.png"
OUT_DIR = "public/products"
COLS, ROWS = 4, 4


def read_png(path):
    with open(path, "rb") as f:
        data = f.read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG"
    pos = 8
    ihdr = None
    idat = b""
    while pos < len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        ctype = data[pos + 4 : pos + 8]
        chunk = data[pos + 8 : pos + 8 + length]
        if ctype == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", chunk)
        elif ctype == b"IDAT":
            idat += chunk
        elif ctype == b"IEND":
            break
        pos += 12 + length
    width, height, bit_depth, color_type, _, _, interlace = ihdr
    assert bit_depth == 8 and color_type == 2 and interlace == 0, (
        f"unsupported PNG format: depth={bit_depth} color={color_type} interlace={interlace}"
    )
    raw = zlib.decompress(idat)
    stride = width * 3
    # Unfilter scanlines.
    out = bytearray(height * stride)
    prev = bytearray(stride)
    pos = 0
    for y in range(height):
        ft = raw[pos]
        pos += 1
        line = bytearray(raw[pos : pos + stride])
        pos += stride
        if ft == 0:
            pass
        elif ft == 1:
            for i in range(3, stride):
                line[i] = (line[i] + line[i - 3]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                left = line[i - 3] if i >= 3 else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                left = line[i - 3] if i >= 3 else 0
                up = prev[i]
                upleft = prev[i - 3] if i >= 3 else 0
                p = left + up - upleft
                pa, pb, pc = abs(p - left), abs(p - up), abs(p - upleft)
                pred = left if (pa <= pb and pa <= pc) else (up if pb <= pc else upleft)
                line[i] = (line[i] + pred) & 0xFF
        else:
            raise ValueError(f"unknown filter type {ft}")
        out[y * stride : (y + 1) * stride] = line
        prev = line
    return width, height, out


def write_png(path, width, height, pixels):
    def chunk(tag, payload):
        c = struct.pack(">I", len(payload)) + tag + payload
        c += struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)
        return c

    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)
        raw += pixels[y * stride : (y + 1) * stride]
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )
    with open(path, "wb") as f:
        f.write(png)


def main():
    width, height, px = read_png(SRC)
    stride = width * 3

    def pixel(x, y):
        o = y * stride + x * 3
        return px[o], px[o + 1], px[o + 2]

    # Background color = most common color along the border pixels.
    from collections import Counter

    border = Counter()
    for x in range(width):
        border[pixel(x, 0)] += 1
        border[pixel(x, height - 1)] += 1
    for y in range(height):
        border[pixel(0, y)] += 1
        border[pixel(width - 1, y)] += 1
    bg = border.most_common(1)[0][0]
    print(f"image {width}x{height}, background={bg}")

    def is_bg(c, tol=12):
        return abs(c[0] - bg[0]) <= tol and abs(c[1] - bg[1]) <= tol and abs(c[2] - bg[2]) <= tol

    # Find runs of fully-background columns/rows (grid separators).
    def bg_runs(line_fn, n):
        runs = []
        start = None
        for i in range(n):
            if line_fn(i):
                if start is None:
                    start = i
            else:
                if start is not None:
                    runs.append((start, i - 1))
                    start = None
        if start is not None:
            runs.append((start, n - 1))
        return runs

    col_bg = bg_runs(lambda x: all(is_bg(pixel(x, y)) for y in range(0, height, 8)), width)
    row_bg = bg_runs(lambda y: all(is_bg(pixel(x, y)) for x in range(0, width, 8)), height)

    def boundaries(runs, n, parts):
        # Interior separator runs -> cut at their midpoints.
        cuts = [0]
        for a, b in runs:
            if a > 0 and b < n - 1:  # interior gap
                cuts.append((a + b) // 2)
        cuts.append(n)
        if len(cuts) != parts + 1:
            # Fallback: even split.
            cuts = [round(i * n / parts) for i in range(parts + 1)]
            print(f"  warning: detected {len(cuts)-1} separators, using even split")
        return cuts

    xs = boundaries(col_bg, width, COLS)
    ys = boundaries(row_bg, height, ROWS)
    print("x cuts:", xs)
    print("y cuts:", ys)

    import os

    os.makedirs(OUT_DIR, exist_ok=True)
    manifest = []
    idx = 0
    for r in range(ROWS):
        for c in range(COLS):
            idx += 1
            x0, x1 = xs[c], xs[c + 1]
            y0, y1 = ys[r], ys[r + 1]
            # Content bounding box inside the cell.
            minx, miny, maxx, maxy = x1, y1, x0, y0
            for y in range(y0, y1):
                for x in range(x0, x1):
                    if not is_bg(pixel(x, y), tol=18):
                        if x < minx:
                            minx = x
                        if x > maxx:
                            maxx = x
                        if y < miny:
                            miny = y
                        if y > maxy:
                            maxy = y
            pad = 8
            minx = max(x0, minx - pad)
            miny = max(y0, miny - pad)
            maxx = min(x1 - 1, maxx + pad)
            maxy = min(y1 - 1, maxy + pad)
            cw, ch = maxx - minx + 1, maxy - miny + 1
            crop = bytearray(cw * ch * 3)
            for y in range(ch):
                src_off = (miny + y) * stride + minx * 3
                crop[y * cw * 3 : (y + 1) * cw * 3] = px[src_off : src_off + cw * 3]
            fname = f"tool-{idx:02d}.png"
            write_png(f"{OUT_DIR}/{fname}", cw, ch, crop)
            manifest.append({"index": idx, "row": r + 1, "column": c + 1, "file": fname, "width": cw, "height": ch})
            print(f"cell r{r+1}c{c+1} -> {fname} ({cw}x{ch})")

    with open(f"{OUT_DIR}/manifest.json", "w") as f:
        json.dump({"source": "products.png", "grid": [ROWS, COLS], "crops": manifest}, f, indent=2)
    print("wrote", f"{OUT_DIR}/manifest.json")


if __name__ == "__main__":
    sys.exit(main())