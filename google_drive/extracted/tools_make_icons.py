"""Reines-Python PNG-Decode/Resize/Encode (kein PIL) – erzeugt Icon-512/192 aus icon-512.png."""
import struct, zlib, pathlib


def read_png(path: pathlib.Path):
    d = path.read_bytes()
    assert d[:8] == b"\x89PNG\r\n\x1a\n", "kein PNG"
    i = 8
    idat = b""
    w = h = bd = ct = None
    while i < len(d):
        ln = struct.unpack(">I", d[i:i + 4])[0]
        typ = d[i + 4:i + 8]
        data = d[i + 8:i + 8 + ln]
        if typ == b"IHDR":
            w, h, bd, ct, _, _, inter = struct.unpack(">IIBBBBB", data)
            assert bd == 8 and ct == 2 and inter == 0, f"unerwartet: bd={bd} ct={ct} inter={inter}"
        elif typ == b"IDAT":
            idat += data
        elif typ == b"IEND":
            break
        i += 12 + ln
    raw = zlib.decompress(idat)
    bpp = 3
    stride = w * bpp
    out = bytearray(h * stride)
    pos = 0
    prev = bytearray(stride)
    for y in range(h):
        f = raw[pos]; pos += 1
        line = bytearray(raw[pos:pos + stride]); pos += stride
        if f == 1:
            for x in range(bpp, stride):
                line[x] = (line[x] + line[x - bpp]) & 0xFF
        elif f == 2:
            for x in range(stride):
                line[x] = (line[x] + prev[x]) & 0xFF
        elif f == 3:
            for x in range(stride):
                left = line[x - bpp] if x >= bpp else 0
                line[x] = (line[x] + ((left + prev[x]) >> 1)) & 0xFF
        elif f == 4:
            for x in range(stride):
                a = line[x - bpp] if x >= bpp else 0
                b = prev[x]
                c = prev[x - bpp] if x >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[x] = (line[x] + pr) & 0xFF
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return w, h, out


def write_png(path: pathlib.Path, w: int, h: int, pix: bytearray):
    raw = bytearray()
    stride = w * 3
    for y in range(h):
        raw.append(0)
        raw += pix[y * stride:(y + 1) * stride]
    comp = zlib.compress(bytes(raw), 9)

    def chunk(typ: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + typ + data + struct.pack(">I", zlib.crc32(typ + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", comp) + chunk(b"IEND", b""))


def resize(w: int, h: int, pix: bytearray, tw: int, th: int) -> bytearray:
    """Box-Filter (Average) – gut für Icons, kein Aliasing."""
    out = bytearray(tw * th * 3)
    for ty in range(th):
        y0 = ty * h // th
        y1 = max(y0 + 1, (ty + 1) * h // th)
        for tx in range(tw):
            x0 = tx * w // tw
            x1 = max(x0 + 1, (tx + 1) * w // tw)
            r = g = b = n = 0
            for yy in range(y0, y1):
                base = yy * w * 3
                for xx in range(x0, x1):
                    o = base + xx * 3
                    r += pix[o]; g += pix[o + 1]; b += pix[o + 2]; n += 1
            o = (ty * tw + tx) * 3
            out[o] = r // n; out[o + 1] = g // n; out[o + 2] = b // n
    return out


src = pathlib.Path("public/icon-1254.png")
w, h, pix = read_png(src)
print(f"Quelle: {w}x{h}")

for target in (512, 192):
    dest = pathlib.Path(f"public/icon-{target}.png")
    write_png(dest, target, target, resize(w, h, pix, target, target))
    print(f"{dest}: {dest.stat().st_size} bytes")
