
"""Erzeugt optimierte PWA-Icons (512/192 px) aus dem 1254er-Original ohne externe Libraries.
Aufruf (einmalig, Dev-Tool):  python3 scripts/make_icons.py
"""
import struct, zlib, sys, os

def read_png(path):
    d = open(path, "rb").read()
    assert d[:8] == b"\x89PNG\r\n\x1a\n"
    pos = 8; idat = b""; w = h = bd = ct = 0; plte = None; trns = None
    while pos < len(d):
        ln = struct.unpack(">I", d[pos:pos+4])[0]; typ = d[pos+4:pos+8]; data = d[pos+8:pos+8+ln]; pos += 12 + ln
        if typ == b"IHDR":
            w, h, bd, ct, comp, flt, il = struct.unpack(">IIBBBBB", data)
            assert bd == 8 and il == 0, "nur 8-bit, nicht-interlaced"
        elif typ == b"PLTE": plte = data
        elif typ == b"tRNS": trns = data
        elif typ == b"IDAT": idat += data
        elif typ == b"IEND": break
    ch = {0:1, 2:3, 3:1, 4:2, 6:4}[ct]
    raw = zlib.decompress(idat)
    stride = w * ch
    rows = []
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        ft = raw[p]; p += 1
        line = bytearray(raw[p:p+stride]); p += stride
        if ft == 1:
            for i in range(ch, stride): line[i] = (line[i] + line[i-ch]) & 255
        elif ft == 2:
            for i in range(stride): line[i] = (line[i] + prev[i]) & 255
        elif ft == 3:
            for i in range(stride): line[i] = (line[i] + ((line[i-ch] if i >= ch else 0) + prev[i]) // 2) & 255
        elif ft == 4:
            for i in range(stride):
                a = line[i-ch] if i >= ch else 0; b = prev[i]; c = prev[i-ch] if i >= ch else 0
                pp = a + b - c
                pa, pb, pc = abs(pp-a), abs(pp-b), abs(pp-c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        rows.append(line); prev = line
    # RGBA auspacken
    rgba = []
    for line in rows:
        row = []
        for x in range(w):
            if ct == 6: row.append(tuple(line[x*4:x*4+4]))
            elif ct == 2: row.append((line[x*3], line[x*3+1], line[x*3+2], 255))
            elif ct == 0: row.append((line[x], line[x], line[x], 255))
            elif ct == 4: row.append((line[x*2], line[x*2], line[x*2], line[x*2+1]))
            elif ct == 3:
                i = line[x]; row.append((plte[i*3], plte[i*3+1], plte[i*3+2], trns[i] if trns and i < len(trns) else 255))
        rgba.append(row)
    return w, h, rgba

def write_png(path, rgba):
    h = len(rgba); w = len(rgba[0])
    raw = bytearray()
    for row in rgba:
        raw.append(0)
        for (r,g,b,a) in row: raw += bytes((r,g,b,a))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    out = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
    out += chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    open(path, "wb").write(out)

def resize(rgba, sw, sh, tw, th):
    out = []
    for ty in range(th):
        y0 = ty * sh / th; y1 = (ty + 1) * sh / th
        row = []
        for tx in range(tw):
            x0 = tx * sw / tw; x1 = (tx + 1) * sw / tw
            r = g = b = a = n = 0.0
            for sy in range(int(y0), min(sh, int(y1) + 1)):
                wy = min(sy + 1, y1) - max(sy, y0)
                if wy <= 0: continue
                for sx in range(int(x0), min(sw, int(x1) + 1)):
                    wx = min(sx + 1, x1) - max(sx, x0)
                    if wx <= 0: continue
                    wgt = wx * wy
                    pr, pg, pb, pa = rgba[sy][sx]
                    r += pr * wgt; g += pg * wgt; b += pb * wgt; a += pa * wgt; n += wgt
            row.append((round(r/n), round(g/n), round(b/n), round(a/n)))
        out.append(row)
    return out

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    pub = os.path.join(os.path.dirname(here), "public")
    src = os.path.join(pub, "icon-1254.png")
    if not os.path.exists(src):
        src = os.path.join(pub, "icon-512.png")
        if struct.unpack(">II", open(src, "rb").read()[16:24])[0] == 512:
            print("Quelle ist bereits 512 px – nichts zu tun."); return
    w, h, rgba = read_png(src)
    for size in (512, 192):
        small = resize(rgba, w, h, size, size)
        dst = os.path.join(pub, f"icon-{size}.png" if size != 192 else "icon-192.png")
        write_png(dst, small)
        print(f"icon-{size}.png: {os.path.getsize(dst)} Bytes")

if __name__ == "__main__":
    main()
