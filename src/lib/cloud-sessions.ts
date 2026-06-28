import { supabase } from "@/integrations/supabase/client";
import type { TrackingType } from "./sessions";

export interface UploadInput {
  blob: Blob;
  type: TrackingType;
  task: string;
  notes: string;
  durationMs: number;
  width: number;
  height: number;
  frameRate: number;
  patientId: string | null;
}

export async function uploadAndCreateSession(input: UploadInput) {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) throw new Error("Not signed in");
  const userId = userData.user.id;
  const sessionId = crypto.randomUUID();
  const ext = input.blob.type.includes("mp4") ? "mp4" : "webm";
  const path = `${userId}/${sessionId}.${ext}`;
  const { error: uploadErr } = await supabase.storage
    .from("recordings")
    .upload(path, input.blob, { contentType: input.blob.type, upsert: false });
  if (uploadErr) throw uploadErr;

  const { error: insertErr } = await supabase.from("sessions").insert({
    id: sessionId,
    clinician_id: userId,
    patient_id: input.patientId,
    type: input.type,
    task: input.task,
    notes: input.notes || null,
    duration_ms: input.durationMs,
    size_bytes: input.blob.size,
    mime_type: input.blob.type,
    width: input.width,
    height: input.height,
    frame_rate: input.frameRate,
    video_path: path,
    status: "captured",
  });
  if (insertErr) throw insertErr;
  return sessionId;
}

export async function getSignedVideoUrl(path: string, expiresIn = 3600) {
  const { data, error } = await supabase.storage.from("recordings").createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteSessionAndVideo(id: string, path: string | null) {
  if (path) await supabase.storage.from("recordings").remove([path]);
  const { error } = await supabase.from("sessions").delete().eq("id", id);
  if (error) throw error;
}
