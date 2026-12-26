/** Projekte & lokaler Speicher – IndexedDB-Verwaltung mit transparenter Speichernutzung. */
import { useEffect, useState } from "react";
import {
  deletePartySession, deleteProject, fmtTimeShort, openProject, refreshPartySessions,
  refreshProjects, resumePartySession, saveCurrentPartySession, saveProject, useApp,
} from "@/lib/store";
import { fmtBytes, idb, storageEstimate } from "@/lib/storage";
import { Btn, Hint, Icon, Panel, Toggle } from "@/ui/components";
import { tr } from "@/i18n";

export default function Projects() {
  const app = useApp();
  const [withAudio, setWithAudio] = useState(app.settings.saveAudioWithProject);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    void refreshProjects();
    void refreshPartySessions();
    void storageEstimate().then(setUsage);
  }, [app.projects.length, app.partySessions.length]);

  const sorted = [...app.projects].sort((a, b) => b.updatedAt - a.updatedAt);
  const usagePct = usage && usage.quota > 0 ? (usage.usage / usage.quota) * 100 : 0;

  return (
    <div className="grid gap-4 max-w-4xl">
      <Panel title={tr("Lokale Projekte")} icon="folder" tone="text-amber"
        right={
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[10.5px] text-mut"> {tr("Audiodaten mitspeichern")} <Toggle on={withAudio} onChange={setWithAudio} label={tr("Audiodaten mitspeichern")} />
            </label>
            <Btn kind="primary" disabled={!app.track} onClick={() => void saveProject(withAudio)}>
              <Icon name="save" size={13} /> {tr("Aktuelles Projekt speichern")} </Btn>
          </div>
        }>
        {sorted.length === 0 ? (
          <div className="px-4 py-8 text-center text-mut text-[12.5px]">
            <Icon name="folder" size={22} className="mx-auto mb-2 text-dim" />
            <p>{tr("Noch keine Projekte gespeichert. Projekte bleiben ausschließlich lokal (IndexedDB) – kein Konto, kein Upload.")}</p>
            {!withAudio && <p className="text-[10.5px] text-dim mt-2">{tr("Hinweis: Ohne „Audiodaten mitspeichern“ werden nur Einstellungen & Analyse-Metadaten abgelegt.")}</p>}
          </div>
        ) : (
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-mut text-[10px] uppercase tracking-[0.12em]">
                <th className="text-left font-medium px-3.5 py-2">{tr("Name")}</th>
                <th className="text-left font-medium px-3 py-2 hidden sm:table-cell">{tr("Dauer")}</th>
                <th className="text-left font-medium px-3 py-2 hidden md:table-cell">{tr("Profil")}</th>
                <th className="text-left font-medium px-3 py-2 hidden md:table-cell">{tr("Audio")}</th>
                <th className="text-left font-medium px-3 py-2">{tr("Geändert")}</th>
                <th className="text-right font-medium px-3.5 py-2">{tr("Aktionen")}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.id} className="border-t border-line/60 hover:bg-panel2/50 transition-colors">
                  <td className="px-3.5 py-2 text-ink font-medium max-w-52 truncate">{p.name}</td>
                  <td className="px-3 py-2 num text-mut hidden sm:table-cell">{fmtTimeShort(p.durationSec)}</td>
                  <td className="px-3 py-2 num text-mut hidden md:table-cell">{p.profile} · {p.intensity} %</td>
                  <td className="px-3 py-2 hidden md:table-cell">
                    <span className={`text-[10px] num px-1.5 py-px rounded border ${p.hasAudio ? "border-[#2c6b49] text-grn" : "border-line text-dim"}`}>
                      {p.hasAudio ? tr("inkl. Audio") : tr("nur Metadaten")}
                    </span>
                  </td>
                  <td className="px-3 py-2 num text-mut">{new Date(p.updatedAt).toLocaleDateString("de-DE")} {new Date(p.updatedAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="px-3.5 py-2 text-right">
                    <div className="inline-flex gap-1">
                      <Btn kind="ghost" onClick={() => void openProject(p.id)} title={tr("Öffnen")}><Icon name="chevron" size={13} /></Btn>
                      <Btn kind="ghost" onClick={() => void deleteProject(p.id)} title={tr("Löschen")}><Icon name="trash" size={13} /></Btn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel title={`Gespeicherte Party-Sessions (${app.partySessions.length})`} icon="headphones" tone="text-teal" term="party_session"
        right={
          <Btn kind="blue" disabled={app.playlist.length === 0} onClick={() => void saveCurrentPartySession()}>
            <Icon name="save" size={13} /> {tr("Aktuelle Party-Session speichern")} </Btn>
        }>
        {app.partySessions.length === 0 ? (
          <div className="px-4 py-6 text-center text-mut text-[12px]"> {tr("Noch keine Party-Session gespeichert. Speichere eine Session, um Playlist, Übergänge, Klang-Szene, 432-Hz-Stimmung und exakte Wiedergabeposition später fortzusetzen.")} </div>
        ) : (
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-mut text-[10px] uppercase tracking-[0.12em]">
                <th className="text-left font-medium px-3.5 py-2">{tr("Session")}</th>
                <th className="text-left font-medium px-3 py-2">{tr("Tracks")}</th>
                <th className="text-left font-medium px-3 py-2">{tr("Position")}</th>
                <th className="text-left font-medium px-3 py-2 hidden sm:table-cell">{tr("Szene & Stimmung")}</th>
                <th className="text-right font-medium px-3.5 py-2">{tr("Aktionen")}</th>
              </tr>
            </thead>
            <tbody>
              {app.partySessions.map((ses) => (
                <tr key={ses.id} className="border-t border-line/60 hover:bg-panel2/50 transition-colors">
                  <td className="px-3.5 py-2 text-ink font-medium">{ses.name}</td>
                  <td className="px-3 py-2 num text-mut">{ses.trackCount}</td>
                  <td className="px-3 py-2 num text-teal">{fmtTimeShort(ses.positionSec)}</td>
                  <td className="px-3 py-2 num text-mut hidden sm:table-cell">
                    {ses.activeSceneId} · {ses.liveTuneEnabled ? `${ses.targetA4Hz.toFixed(0)} Hz` : "Original"}
                  </td>
                  <td className="px-3.5 py-2 text-right">
                    <div className="inline-flex gap-1">
                      <Btn kind="blue" onClick={() => void resumePartySession(ses.id)} className="h-7 text-[11px]">
                        <Icon name="play" size={11} /> {tr("Fortsetzen")} </Btn>
                      <Btn kind="ghost" onClick={() => void deletePartySession(ses.id)} title={tr("Löschen")}>
                        <Icon name="trash" size={13} />
                      </Btn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel title={tr("Speicherverwaltung")} icon="gear">
        <div className="p-3.5 grid gap-3">
          {usage && (
            <div>
              <div className="flex justify-between text-[11px] text-mut mb-1">
                <span>{tr("Browser-Speicher (gesamte Origin-Nutzung)")}</span>
                <span className="num">{fmtBytes(usage.usage)} / {usage.quota ? fmtBytes(usage.quota) : "unbegrenzt"}</span>
              </div>
              <div className="h-2 bg-panel3 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${usagePct > 80 ? "bg-rd" : usagePct > 50 ? "bg-amber" : "bg-grn"}`} style={{ width: `${Math.min(100, Math.max(1, usagePct))}%` }} />
              </div>
            </div>
          )}
          <p className="text-[11px] text-mut leading-relaxed"> {tr("Gespeichert werden: Projekt-Metadaten & Einstellungen (immer), Audiodaten (nur mit Auswahl oben), Presets & Einstellungen (localStorage). Große Audiodateien werden nicht unkontrolliert dupliziert – Verarbeitungs-Puffer existieren nur im Arbeitsspeicher und werden beim Schließen freigegeben.")} </p>
          <div className="flex flex-wrap gap-2">
            <Btn kind="danger" onClick={() => {
              if (!confirmClear) { setConfirmClear(true); setTimeout(() => setConfirmClear(false), 3500); return; }
              void idb.clearAll().then(async () => { await refreshProjects(); setConfirmClear(false); });
            }}>
              <Icon name="trash" size={13} /> {confirmClear ? tr("Wirklich alles löschen?") : tr("Alle lokalen Daten löschen")}
            </Btn>
          </div>
        </div>
      </Panel>

      <Hint> {tr("Alles bleibt auf diesem Gerät: Kein Audio verlässt den Browser. Projekte überleben einen Browser-Neustart und sind auch offline verfügbar (Service-Worker-Cache der App-Shell).")} </Hint>
    </div>
  );
}
