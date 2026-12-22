/** File types a field agent may send, by extension. WhatsApp voice notes are .opus/.ogg. */
export const MEDIA: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf",
  mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", "3gp": "video/3gpp",
};
export const MAX_BYTES = 14 * 1024 * 1024;
export const ACCEPT = "image/*,audio/*,video/*,.pdf,.opus";
export const extension = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
