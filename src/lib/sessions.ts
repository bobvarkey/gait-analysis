export type TrackingType = "gait" | "hand";

export const GAIT_TASKS = [
  "10-meter walk",
  "Timed up & go",
  "Tandem walk",
  "Free walking",
  "Turn test",
];
export const HAND_TASKS = [
  "Finger tapping",
  "Hand open/close",
  "Pronation/supination",
  "Pinch grip",
  "Reach & grasp",
];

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

export function metasToCSV<T extends Record<string, unknown>>(rows: T[]): string {
  if (rows.length === 0) return "";
  const headers = Array.from(
    rows.reduce<Set<string>>((acc, r) => {
      Object.keys(r).forEach((k) => acc.add(k));
      return acc;
    }, new Set()),
  );
  const escape = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const out = [headers.join(",")];
  for (const r of rows) out.push(headers.map((h) => escape(r[h])).join(","));
  return out.join("\n");
}

/** Demo metric synthesizer used until a FreeMoCap backend is wired in. */
export function synthesizeMetrics(type: TrackingType, durationMs: number) {
  const seed = (durationMs * 9301 + 49297) % 233280;
  const rnd = (n: number) => ((seed * (n + 1)) % 1000) / 1000;
  if (type === "gait") {
    const cadence = Math.round(95 + rnd(1) * 30);
    const strideLength = +(1.15 + rnd(2) * 0.4).toFixed(2);
    const stepWidth = +(0.08 + rnd(3) * 0.06).toFixed(3);
    const speed = +((cadence / 60) * (strideLength / 2)).toFixed(2);
    const sway = +(2.1 + rnd(4) * 1.8).toFixed(2);
    const symmetry = +(0.88 + rnd(5) * 0.1).toFixed(2);
    const kneeFlex = Math.round(55 + rnd(6) * 15);
    const hipFlex = Math.round(28 + rnd(7) * 10);
    const ankleDorsi = Math.round(10 + rnd(8) * 8);
    const series = Array.from({ length: 32 }).map((_, i) => ({
      t: i,
      left: +(Math.sin(i / 3 + rnd(9)) * 0.5 + 0.5).toFixed(3),
      right: +(Math.sin(i / 3 + Math.PI + rnd(10)) * 0.5 + 0.5).toFixed(3),
    }));
    return {
      cadence_spm: cadence,
      stride_length_m: strideLength,
      step_width_m: stepWidth,
      gait_speed_mps: speed,
      sway_cm: sway,
      symmetry_index: symmetry,
      joint_angles_deg: { knee_flexion: kneeFlex, hip_flexion: hipFlex, ankle_dorsi: ankleDorsi },
      vertical_com_series: series,
    } as Record<string, unknown>;
  }
  const tapRate = Math.round(3 + rnd(1) * 3);
  const rom = Math.round(70 + rnd(2) * 25);
  const tremor = +(0.4 + rnd(3) * 1.2).toFixed(2);
  const symmetry = +(0.82 + rnd(4) * 0.14).toFixed(2);
  const pinch = +(4.5 + rnd(5) * 2.5).toFixed(1);
  const series = Array.from({ length: 32 }).map((_, i) => ({
    t: i,
    thumb: +(Math.sin(i / 2 + rnd(6)) * 0.5 + 0.5).toFixed(3),
    index: +(Math.sin(i / 2 + 0.5 + rnd(7)) * 0.5 + 0.5).toFixed(3),
  }));
  return {
    tap_rate_hz: tapRate,
    range_of_motion_deg: rom,
    tremor_amplitude_mm: tremor,
    symmetry_index: symmetry,
    pinch_force_n: pinch,
    finger_distance_series: series,
  } as Record<string, unknown>;
}
