import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../integrations/supabase/types";
import type { ChatMessage } from "./peer-chat";

export const mergeMessages = (...histories: ChatMessage[][]): ChatMessage[] =>
  [...new Map(histories.flat().map((message) => [message.id, message])).values()]
    .sort((a, b) => a.timestamp - b.timestamp);

export const loadCloudHistory = async (
  client: SupabaseClient<Database> | null,
  roomCode: string,
): Promise<ChatMessage[]> => {
  if (!client) return [];
  try {
    // Descending before the limit selects the latest 100, not the earliest 100.
    const { data, error } = await client.from("messages")
      .select("id,sender,text,timestamp")
      .eq("room_code", roomCode)
      .order("timestamp", { ascending: false })
      .limit(100);
    return error ? [] : mergeMessages(data ?? []);
  } catch {
    return [];
  }
};

export const saveCloudMessage = async (
  client: SupabaseClient<Database> | null,
  roomCode: string,
  message: ChatMessage,
): Promise<void> => {
  if (!client) return;
  try {
    await client.from("messages").upsert({
      id: message.id,
      room_code: roomCode,
      sender: message.sender,
      text: message.text,
      timestamp: message.timestamp,
    }, { onConflict: "id", ignoreDuplicates: true });
  } catch {
    // Persistence is best-effort; PeerJS and local storage remain independent.
  }
};