import mp3 from "@audio/encode-mp3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 3-Sekunden-Track mit ID3v2.4 + APIC-Cover via stream:true, meta
const sr = 44100, n = sr * 3;
const ch = [0, 1].map((k) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = 0.35 * Math.sin(2 * Math.PI * (220 + k * 110) * i / sr); return a; });
const png = fs.readFileSync(path.join(__dirname, "..", "public", "icon-192.png"));
const meta = { title: "Cover Test Song", artist: "ID3 Tester", album: "Test Album", genre: "Electronic", year: "2026", pictures: [{ mime: "image/png", type: 3, data: png }] };
const enc = await mp3({ sampleRate: sr, channels: 2, bitrate: 192, frames: n, stream: true, meta });
const parts = [enc.encode(ch), enc.flush()];
const head = enc.head?.();
let total = 0; for (const p of parts) total += p.length;
const all = new Uint8Array(total); let off = 0;
for (const p of parts) { all.set(p, off); off += p.length; }
if (head) all.set(head.subarray(0, Math.min(head.length, all.length)), 0);
const outPath = process.env.COVER_MP3_OUT || "/tmp/e2e/cover_test.mp3";
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, all);
console.log("bytes", all.length, "head", head?.length ?? null, "starts", Buffer.from(all.slice(0, 3)).toString("ascii") || Buffer.from(all.slice(0,6)).toString("hex"));
enc.free();
