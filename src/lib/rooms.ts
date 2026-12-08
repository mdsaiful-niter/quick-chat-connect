import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../integrations/supabase/types";
import { generateRoomCode } from "./peer-chat";

export type RoomStatus = "active" | "dismissed" | "not-found" | "unavailable";

const CREATOR_TOKEN_PREFIX = "quickchat-creator-";

const isUniqueViolation = (error: { code?: string } | null) => error?.code === "23505";

export const generateCreatorToken = (): string => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

export const hashCreatorToken = async (token: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

export const getCreatorToken = (roomCode: string): string | null => {
  try {
    return localStorage.getItem(`${CREATOR_TOKEN_PREFIX}${roomCode.trim().toUpperCase()}`);
  } catch {
    return null;
  }
};

const storeCreatorToken = (roomCode: string, token: string) => {
  try {
    localStorage.setItem(`${CREATOR_TOKEN_PREFIX}${roomCode}`, token);
  } catch {
    // Without storage the creator cannot dismiss later; the room still works.
  }
};

export const clearCreatorToken = (roomCode: string) => {
  try {
    localStorage.removeItem(`${CREATOR_TOKEN_PREFIX}${roomCode.trim().toUpperCase()}`);
  } catch {
    // Storage may be unavailable; nothing else to clean up.
  }
};

export const createPersistentRoom = async (
  client: SupabaseClient<Database> | null,
  createdBy: string,
  nextCode: () => string = generateRoomCode,
  maxAttempts = 5,
): Promise<{ code: string; creatorToken: string }> => {
  if (!client) throw new Error("Room service is unavailable. Please try again.");

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = nextCode();
    const creatorToken = generateCreatorToken();
    const creatorTokenHash = await hashCreatorToken(creatorToken);
    const { error } = await client.from("rooms").insert({
      code,
      created_by: createdBy,
      creator_token_hash: creatorTokenHash,
    });

    if (!error) {
      storeCreatorToken(code, creatorToken);
      return { code, creatorToken };
    }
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
  creatorToken: string | null = getCreatorToken(roomCode),
): Promise<boolean> => {
  if (!client || !creatorToken) return false;

  try {
    const { data, error } = await client.rpc("dismiss_room", {
      p_code: roomCode.trim().toUpperCase(),
      p_token: creatorToken,
    });
    const dismissed = !error && data === true;
    if (dismissed) clearCreatorToken(roomCode);
    return dismissed;
  } catch {
    return false;
  }
};
