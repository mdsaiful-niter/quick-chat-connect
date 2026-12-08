import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../integrations/supabase/types";
import { generateRoomCode } from "./peer-chat";

export type RoomStatus = "active" | "dismissed" | "not-found" | "unavailable";

const isUniqueViolation = (error: { code?: string } | null) => error?.code === "23505";

export const createPersistentRoom = async (
  client: SupabaseClient<Database> | null,
  createdBy: string,
  nextCode: () => string = generateRoomCode,
  maxAttempts = 5,
): Promise<string> => {
  if (!client) throw new Error("Room service is unavailable. Please try again.");

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = nextCode();
    const { error } = await client.from("rooms").insert({ code, created_by: createdBy });

    if (!error) return code;
    if (!isUniqueViolation(error)) {
      throw new Error("Could not create room. Please try again.");
    }
  }

  throw new Error("Could not allocate a room code. Please try again.");
};

export const getRoomStatus = async (
  client: SupabaseClient<Database> | null,
  roomCode: string,
): Promise<RoomStatus> => {
  if (!client) return "unavailable";

  try {
    const { data, error } = await client.from("rooms")
      .select("code,dismissed_at")
      .eq("code", roomCode.trim().toUpperCase())
      .maybeSingle();

    if (error) return error.code === "PGRST116" ? "not-found" : "unavailable";
    if (!data) return "not-found";
    return data.dismissed_at === null ? "active" : "dismissed";
  } catch {
    return "unavailable";
  }
};

export const dismissPersistentRoom = async (
  client: SupabaseClient<Database> | null,
  roomCode: string,
): Promise<boolean> => {
  if (!client) return false;

  try {
    const { data, error } = await client.rpc("dismiss_room", {
      p_code: roomCode.trim().toUpperCase(),
    });
    return !error && data === true;
  } catch {
    return false;
  }
};
