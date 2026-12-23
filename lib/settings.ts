import { cache } from "react";
import { userClient } from "./supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

/** The admin's switches (Admin > Settings). Defaults apply until 011_unit_reports.sql has run. */
export type Level = "lga" | "unit" | "both";
export type GpsMode = "off" | "record" | "require";
export type Settings = {
  reporting_level: Level; gps_mode: GpsMode; gps_radius_m: number; photo_required: boolean;
  show_candidates: boolean; show_candidate_photos: boolean; state_assembly: boolean;
};
export const DEFAULTS: Settings = {
  reporting_level: "lga", gps_mode: "record", gps_radius_m: 1000, photo_required: false,
  show_candidates: true, show_candidate_photos: false, state_assembly: false,
};
export const LEVELS: Record<Level, string> = {
  lga: "LGA totals only", unit: "Polling units only", both: "Both polling units and LGA totals",
};
export const GPS_MODES: Record<GpsMode, string> = {
  off: "Off: do not ask for location",
  record: "Record: ask for location, but allow a report without it",
  require: "Require: no report without a location",
};

/** Read once per request: the menu and the page both ask, but only one query is sent. */
const readSettings = cache(async (): Promise<Settings> => {
  const db = await userClient();
  const { data, error } = await db.from("app_settings").select("*").maybeSingle();
  if (error || !data) return DEFAULTS;
  return { ...DEFAULTS, ...(data as Partial<Settings>) };
});

// The client argument is kept so callers read naturally; the signed-in user's own client is used.
export const getSettings = (_db?: SupabaseClient): Promise<Settings> => readSettings();
