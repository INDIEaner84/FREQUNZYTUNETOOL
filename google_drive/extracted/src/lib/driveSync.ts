// KI-frei / local-first Google-Drive-Sync für die INDIEANER Jam Machine.
// Nutzt ausschließlich die offizielle Google Identity Services (GIS) für OAuth
// und die Google Drive REST API v3 für Datei-Transfer. Kein Fremd-SDK, keine KI.
//
// Einrichtung (einmalig, damit die App auf DEIN Drive zugreifen darf):
//   1. Google Cloud Console -> APIs & Services -> "Drive API" aktivieren.
//   2. Anmeldedaten -> OAuth-Client-ID (Typ "Webanwendung") erstellen.
//   3. Unter "Autorisierte JavaScript-Herkunft" die Vorschau-URL dieser App eintragen.
//   4. Die erzeugte Client-ID hier eintragen (wird lokal gespeichert).
// Danach "Mit Google verbinden" klicken und im Popup einloggen.

import type { StoredJam } from "./storage";

const CLIENT_ID_KEY = "indieaner.driveClientId";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER_NAME = "INDIEANER Jams";
const API = "https://www.googleapis.com/drive/v3";

export interface DriveRemoteJam {
  fileId: string;
  name: string;
  modifiedTime: string;
  jam: StoredJam;
}

/** Beim Build/Dev-Server gesetzte Client-ID (VITE_GOOGLE_CLIENT_ID) als Default. */
const ENV_CLIENT_ID =
  typeof import.meta !== "undefined" ? (import.meta.env?.VITE_GOOGLE_CLIENT_ID ?? "").trim() : "";

export function getClientId(): string {
  try { return localStorage.getItem(CLIENT_ID_KEY) ?? ENV_CLIENT_ID; } catch { return ENV_CLIENT_ID; }
}
/** True, wenn die Client-ID aus der Build-Konfiguration kommt (nicht lokal eingetragen). */
export function isEnvConfigured(): boolean { return ENV_CLIENT_ID.length > 0; }
export function setClientId(id: string): void {
  try { if (id.trim()) localStorage.setItem(CLIENT_ID_KEY, id.trim()); else localStorage.removeItem(CLIENT_ID_KEY); } catch { /* ignore */ }
}
export function isConfigured(): boolean { return getClientId().trim().length > 0; }

let token: string | null = null;

type GisWindow = Window & typeof globalThis & {
  google?: { accounts?: { oauth2?: any } };
};

function loadGis(): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = window as GisWindow;
    if (w.google?.accounts?.oauth2) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Google Identity Services konnte nicht geladen werden (kein Netz oder Popup blockiert?)"));
    document.head.appendChild(s);
  });
}

/** Öffnet den Google-Login-Popup und speichert das Zugriffstoken im Speicher. */
export async function connect(): Promise<string> {
  await loadGis();
  const oauth2 = (window as GisWindow).google?.accounts?.oauth2;
  const clientId = getClientId();
  if (!oauth2) throw new Error("Google Identity Services nicht verfügbar.");
  if (!clientId) throw new Error("Keine Google Client-ID konfiguriert.");
  token = await new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp: any) => {
        if (resp.error) { reject(new Error(resp.error_description || resp.error)); return; }
        resolve(resp.access_token as string);
      },
    });
    client.requestAccessToken({ prompt: "" });
  });
  return token;
}

export function isConnected(): boolean { return token !== null; }

async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!token) await connect();
  return fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
}

async function getFolderId(): Promise<string> {
  const q = `name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const res = await authedFetch(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`);
  if (!res.ok) throw new Error(`Drive-Fehler ${res.status}`);
  const data = await res.json();
  if (data.files && data.files.length) return data.files[0].id as string;
  const c = await authedFetch(`${API}/files?fields=id,name`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  const created = await c.json();
  return created.id as string;
}

/** Dateinamen für Drive/Export: Dateisystem-ungültige Zeichen raus, max. 80 Zeichen. */
export function safeName(name: string): string {
  return (name || "Jam").replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
}

/**
 * Baut den multipart/related-Body für den Drive-Upload (rein, testbar):
 * Teil 1 = Datei-Metadaten (name, parents), Teil 2 = Jam-JSON.
 */
export function buildUploadBody(
  jam: StoredJam,
  folderId: string,
  boundary = "INDIEANER_BOUNDARY_7Q",
): { fileName: string; body: string; contentType: string } {
  const payload = JSON.stringify({ schema: "indieaner.jam/v1", jam });
  const fileName = `${safeName(jam.name)}.jam.json`;
  const meta = JSON.stringify({ name: fileName, parents: [folderId] });
  const body = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    meta,
    `--${boundary}`,
    "Content-Type: application/json",
    "",
    payload,
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return { fileName, body, contentType: `multipart/related; boundary=${boundary}` };
}

/** Listet alle im Drive-Ordner liegenden Jams auf (neueste zuerst). */
export async function listRemote(): Promise<DriveRemoteJam[]> {
  const folderId = await getFolderId();
  const q = `'${folderId}' in parents and name contains '.jam.json' and trashed = false`;
  const res = await authedFetch(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`);
  if (!res.ok) throw new Error(`Drive-Fehler ${res.status}`);
  const data = await res.json();
  const out: DriveRemoteJam[] = [];
  for (const f of (data.files ?? []) as any[]) {
    try {
      const jr = await authedFetch(`${API}/files/${f.id}?alt=media`);
      if (!jr.ok) continue;
      const parsed = JSON.parse(await jr.text());
      const jam = (parsed.jam ?? parsed) as StoredJam;
      out.push({ fileId: f.id, name: String(f.name).replace(/\.jam\.json$/, ""), modifiedTime: f.modifiedTime, jam });
    } catch { /* ungültige Datei überspringen */ }
  }
  return out;
}

/** Drive-Suchquery für einen Jam-Namen im Zielordner (Doppelerkennung). */
export function duplicateSearchQuery(folderId: string, fileName: string): string {
  const escaped = fileName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  return `'${folderId}' in parents and name = '${escaped}' and trashed = false`;
}

/**
 * Lädt das aktuelle Jam als .jam.json in den Drive-Ordner hoch.
 * Doppelerkennung: existiert im Zielordner bereits eine Datei mit demselben
 * Namen, wird deren Inhalt aktualisiert (PATCH) statt eine zweite anzulegen.
 * Rückgabe: "created" = neue Datei, "updated" = bestehende ersetzt.
 */
export async function uploadJam(jam: StoredJam): Promise<"created" | "updated"> {
  const folderId = await getFolderId();
  const fileName = `${safeName(jam.name)}.jam.json`;
  const payload = JSON.stringify({ schema: "indieaner.jam/v1", jam });

  // 1) Doppelte-Check: gleicher Name im Zielordner?
  const searchRes = await authedFetch(
    `${API}/files?q=${encodeURIComponent(duplicateSearchQuery(folderId, fileName))}&fields=files(id,name)&pageSize=2`,
  );
  if (!searchRes.ok) throw new Error(`Drive-Fehler ${searchRes.status}`);
  const existing = ((await searchRes.json()).files ?? [])[0] as { id?: string } | undefined;

  // 2a) Vorhandene Datei inhaltlich aktualisieren
  if (existing?.id) {
    const upd = await authedFetch(`${API}/files/${existing.id}?uploadType=media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
    if (!upd.ok) throw new Error(`Update fehlgeschlagen (${upd.status})`);
    return "updated";
  }

  // 2b) Neue Datei anlegen
  const { body, contentType } = buildUploadBody(jam, folderId);
  const res = await authedFetch(`${API}/files?uploadType=multipart&fields=id,name`, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body,
  });
  if (!res.ok) throw new Error(`Upload fehlgeschlagen (${res.status})`);
  return "created";
}

export async function downloadJam(fileId: string): Promise<StoredJam> {
  const res = await authedFetch(`${API}/files/${fileId}?alt=media`);
  if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status})`);
  const parsed = JSON.parse(await res.text());
  return (parsed.jam ?? parsed) as StoredJam;
}

export async function deleteRemote(fileId: string): Promise<void> {
  const res = await authedFetch(`${API}/files/${fileId}`, { method: "DELETE" });
  if (!res.ok && res.status !== 204) throw new Error(`Löschen fehlgeschlagen (${res.status})`);
}

/* ---------------- rein lokaler JSON-Export / -Import ---------------- */

export function exportJamJson(jam: StoredJam): void {
  const blob = new Blob([JSON.stringify({ schema: "indieaner.jam/v1", jam }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName(jam.name)}.jam.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseJamJson(text: string): StoredJam {
  const parsed = JSON.parse(text);
  return (parsed.jam ?? parsed) as StoredJam;
}
