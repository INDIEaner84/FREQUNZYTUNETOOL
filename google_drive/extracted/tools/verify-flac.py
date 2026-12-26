#!/usr/bin/env python3
"""Unabhängige Prüfung des FLAC-Encoders gegen libsndfile (libFLAC).

Der Encoder in `src/lib/audio/flac.ts` ist eine Eigenimplementierung. Dieses
Skript ist der Gegencheck mit einer *fremden* Referenz: libFLAC über
libsndfile. Es wird nicht beim App-Betrieb gebraucht, sondern nur, wenn sich
am Encoder etwas ändert.

Voraussetzungen (nur für dieses Werkzeug):
    python3 -m venv .venv-flac
    .venv-flac/bin/pip install soundfile

Benutzung:
    # 1) Testdateien + Referenz-PCM aus der App schreiben
    DumpTestCase=1 npx vitest run src/lib/audio/__tests__/flac.test.ts
    # (setzt FLAC_DUMP=<pfad>, siehe Testkommentar)

    # 2) Dateien gegen libsndfile prüfen
    .venv-flac/bin/python tools/verify-flac.py /tmp/verify.flac

Das Skript liest `<datei>.flac` und vergleicht die dekodierten Samples mit
`<datei>.flac.i32` (int32-LE, kanalweise), falls vorhanden; sonst prüft es
nur, ob libsndfile die Datei fehlerfrei öffnet und die erwartete Länge liefert.
"""

from __future__ import annotations

import json
import os
import sys

try:
    import numpy as np
    import soundfile as sf
except ImportError:  # pragma: no cover
    sys.exit("Bitte zuerst installieren: pip install soundfile numpy")

SCALE = {16: 2**16, 24: 2**8, 32: 1}


def check(flac_path: str) -> bool:
    info_path = f"{flac_path}.json"
    meta = json.load(open(info_path)) if os.path.exists(info_path) else {}
    ref_path = f"{flac_path}.i32"

    try:
        data, sr = sf.read(flac_path, dtype="int32", always_2d=True)
        described = sf.info(flac_path)
    except Exception as exc:  # noqa: BLE001
        print(f"✗ {os.path.basename(flac_path)}: libsndfile kann die Datei nicht lesen: {exc}")
        return False

    bit_depth = meta.get("bitDepth", int(str(described.subtype).replace("PCM_", "")))
    channels = meta.get("chans", described.channels)
    length = meta.get("len", len(data))

    ok = True
    if described.samplerate != meta.get("sr", described.samplerate):
        print(f"✗ Samplerate {described.samplerate} != erwartet {meta['sr']}")
        ok = False
    if described.channels != channels:
        print(f"✗ Kanäle {described.channels} != erwartet {channels}")
        ok = False
    if len(data) != length:
        print(f"✗ Länge {len(data)} != erwartet {length}")
        ok = False

    if os.path.exists(ref_path) and ok:
        ref = np.fromfile(ref_path, dtype="<i4")
        scale = SCALE.get(bit_depth, 1)
        got = data.astype(np.int64) // scale
        for c in range(channels):
            expected = ref[c * length : (c + 1) * length].astype(np.int64)
            if not np.array_equal(got[:, c], expected):
                worst = int(np.max(np.abs(got[:, c] - expected)))
                print(f"✗ Kanal {c}: Abweichung bis {worst} LSB")
                ok = False

    status = "✓ bit-genau" if ok and os.path.exists(ref_path) else "✓ lesbar" if ok else "✗"
    print(
        f"{status}  {os.path.basename(flac_path)}: {len(data)} Samples, {described.samplerate} Hz, "
        f"{described.channels} Kanal/Kanäle, {bit_depth} bit, {os.path.getsize(flac_path) / 1e6:.2f} MB"
    )
    return ok


def main() -> int:
    paths = sys.argv[1:]
    if not paths:
        print(__doc__)
        return 2
    results = [check(p) for p in paths]
    print("\nGesamt:", "alle Dateien in Ordnung ✓" if all(results) else "Fehler gefunden ✗")
    return 0 if all(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
