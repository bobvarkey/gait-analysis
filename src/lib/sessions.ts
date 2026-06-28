import { get, set, del, keys } from "idb-keyval";

export type TrackingType = "gait" | "hand";

export interface SessionMeta {
  id: string;
  participantId: string;
  type: TrackingType;
  task: string;
  notes: string;
  durationMs: number;
  sizeBytes: number;
  mimeType: string;
  createdAt: number;
  facingMode: "user" | "environment";
  width: number;
  height: number;
  frameRate: number;
}

const METAS_KEY = "mt:session:metas";

export async function listSessions(): Promise<SessionMeta[]> {
  const metas = (await get<SessionMeta[]>(METAS_KEY)) ?? [];
  return [...metas].sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveSession(meta: SessionMeta, blob: Blob) {
  await set(`mt:session:blob:${meta.id}`, blob);
  const metas = (await get<SessionMeta[]>(METAS_KEY)) ?? [];
  metas.push(meta);
  await set(METAS_KEY, metas);
}

export async function getSessionBlob(id: string): Promise<Blob | undefined> {
  return get<Blob>(`mt:session:blob:${id}`);
}

export async function deleteSession(id: string) {
  await del(`mt:session:blob:${id}`);
  const metas = (await get<SessionMeta[]>(METAS_KEY)) ?? [];
  await set(
    METAS_KEY,
    metas.filter((m) => m.id !== id),
  );
}

export async function clearAll() {
  const allKeys = await keys();
  await Promise.all(
    allKeys
      .filter((k) => typeof k === "string" && k.startsWith("mt:"))
      .map((k) => del(k)),
  );
}

export function metasToCSV(metas: SessionMeta[]): string {
  const headers = [
    "id",
    "participantId",
    "type",
    "task",
    "notes",
    "durationMs",
    "sizeBytes",
    "mimeType",
    "createdAt",
    "createdAtISO",
    "facingMode",
    "width",
    "height",
    "frameRate",
  ];
  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = metas.map((m) =>
    [
      m.id,
      m.participantId,
      m.type,
      m.task,
      m.notes,
      m.durationMs,
      m.sizeBytes,
      m.mimeType,
      m.createdAt,
      new Date(m.createdAt).toISOString(),
      m.facingMode,
      m.width,
      m.height,
      m.frameRate,
    ]
      .map(escape)
      .join(","),
  );
  return [headers.join(","), ...rows].join("\n");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

export function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
