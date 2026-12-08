import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Copy, LogOut, Check, Wifi, WifiOff, Trash2 } from "lucide-react";
import { createRoom, joinRoom, sendMessage, disconnect, ChatMessage } from "@/lib/peer-chat";
import { clearCreatorToken, dismissPersistentRoom, getCreatorToken, getRoomStatus } from "@/lib/rooms";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/history-client";
import { loadCloudHistory, mergeMessages, saveCloudMessage } from "@/lib/chat-history";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface ChatRoomProps {
  roomCode: string;
  username: string;
  isCreator: boolean;
  onLeave: () => void;
}

const STORAGE_KEY_PREFIX = "quickchat-room-";
const MAX_STORED_MESSAGES = 100;
const POLL_INTERVAL_MS = 3000;

const loadStoredMessages = (roomCode: string): ChatMessage[] => {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${roomCode}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is ChatMessage =>
          typeof m === "object" &&
          m !== null &&
          typeof (m as ChatMessage).id === "string" &&
          typeof (m as ChatMessage).text === "string" &&
          typeof (m as ChatMessage).sender === "string" &&
          typeof (m as ChatMessage).timestamp === "number",
      )
      .slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
};

const saveStoredMessages = (roomCode: string, messages: ChatMessage[]) => {
  try {
    const key = `${STORAGE_KEY_PREFIX}${roomCode}`;
    if (messages.length === 0) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, JSON.stringify(messages.slice(-MAX_STORED_MESSAGES)));
  } catch {
    // Storage full or unavailable (e.g. private mode) — chat still works in memory.
  }
};

const ChatRoom = ({ roomCode, username, isCreator, onLeave }: ChatRoomProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadStoredMessages(roomCode));
  const [newMessage, setNewMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [connected, setConnected] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [creatorToken] = useState<string | null>(() => getCreatorToken(roomCode));
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dismissalHandledRef = useRef(false);

  const exitDismissedRoom = useCallback(() => {
    if (dismissalHandledRef.current) return false;
    dismissalHandledRef.current = true;
    try {
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}${roomCode}`);
      clearCreatorToken(roomCode);
    } catch {
      // Storage may be unavailable; the dismissed room still cannot be used.
    }
    setMessages([]);
    onLeave();
    return true;
  }, [onLeave, roomCode]);

  useEffect(() => {
    if (!dismissalHandledRef.current) saveStoredMessages(roomCode, messages);
  }, [messages, roomCode]);

  useEffect(() => {
    let active = true;

    const syncRoom = async () => {
      const [history, status] = await Promise.all([
        loadCloudHistory(supabase, roomCode),
        getRoomStatus(supabase, roomCode),
      ]);
      if (!active || dismissalHandledRef.current) return;

      if (status === "dismissed" || status === "not-found") {
        toast.info("This room was dismissed.");
        exitDismissedRoom();
        return;
      }

      setMessages((previous) => mergeMessages(history, previous).slice(-MAX_STORED_MESSAGES));
    };

    void syncRoom();
    const interval = window.setInterval(() => void syncRoom(), POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [exitDismissedRoom, roomCode]);

  useEffect(() => {
    let active = true;
    const handlers = {
      onMessage: (msg: ChatMessage) => {
        if (!active || dismissalHandledRef.current) return;
        setMessages((previous) =>
          previous.some((message) => message.id === msg.id)
            ? previous
            : [...previous, msg].slice(-MAX_STORED_MESSAGES),
        );
        void saveCloudMessage(supabase, roomCode, msg);
      },
      onConnection: () => {
        if (!active) return;
        setConnected(true);
        toast.success("Someone joined the room!");
      },
      onDisconnection: () => {
        if (active) setConnected(false);
      },
      onError: () => {
        if (active) setConnected(false);
      },
    };

    const connectInBackground = async () => {
      try {
        if (isCreator) {
          await createRoom(roomCode, handlers);
        } else {
          await joinRoom(roomCode, handlers);
          if (active) setConnected(true);
        }
      } catch {
        // PeerJS is a live-delivery bonus only; persistent chat remains usable.
        if (active) setConnected(false);
      }
    };

    void connectInBackground();
    return () => {
      active = false;
      disconnect();
    };
  }, [roomCode, isCreator]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    const text = newMessage.trim();
    if (!text || dismissalHandledRef.current) return;

    const msg = sendMessage(text, username);
    void saveCloudMessage(supabase, roomCode, msg);
    setMessages((previous) => [...previous, msg].slice(-MAX_STORED_MESSAGES));
    setNewMessage("");
  };

  const handleKeyPress = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const copyRoomCode = () => {
    navigator.clipboard.writeText(roomCode);
    setCopied(true);
    toast.success("Room code copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLeave = () => {
    disconnect();
    onLeave();
  };

  const handleDismiss = async () => {
    setDismissing(true);
    const dismissed = await dismissPersistentRoom(supabase, roomCode, creatorToken);
    setDismissing(false);

    if (!dismissed) {
      toast.error("Could not dismiss room. Please try again.");
      return;
    }

    toast.success("Room dismissed. Its history was deleted.");
    exitDismissedRoom();
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="glass-strong border-b border-border/50 px-4 py-3 flex items-center justify-between sticky top-0 z-10 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleLeave}
            aria-label="Leave room"
            className="hover:bg-destructive/20 hover:text-destructive shrink-0"
          >
            <LogOut className="w-5 h-5" />
          </Button>
          <div className="min-w-0">
            <h1 className="font-display font-semibold text-lg">QuickChat</h1>
            <div className="flex items-center gap-2">
              <p className="text-xs text-muted-foreground truncate">Welcome, {username}</p>
              {connected ? (
                <span className="flex items-center gap-1 text-xs text-primary shrink-0">
                  <Wifi className="w-3 h-3" /> Connected
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                  <WifiOff className="w-3 h-3" /> Waiting...
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={copyRoomCode}
            className="flex items-center gap-2 glass px-3 py-2 rounded-lg hover:bg-secondary/80 transition-colors group"
          >
            <span className="font-mono text-sm tracking-wider text-primary">{roomCode}</span>
            {copied ? (
              <Check className="w-4 h-4 text-primary" />
            ) : (
              <Copy className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
            )}
          </button>

          {creatorToken && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10">
                <Trash2 className="w-4 h-4 sm:mr-2" />
                <span className="hidden sm:inline">Dismiss Room</span>
                <span className="sr-only sm:hidden">Dismiss Room</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Dismiss this room?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently deletes room {roomCode} and its message history for everyone. The code will no longer be joinable.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={dismissing}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => void handleDismiss()}
                  disabled={dismissing}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {dismissing ? "Dismissing..." : "Dismiss Room"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          )}
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center py-20">
            <div className="w-16 h-16 rounded-2xl glass-strong flex items-center justify-center mb-4 gradient-border">
              <Send className="w-8 h-8 text-primary" />
            </div>
            <p className="text-muted-foreground mb-2">No messages yet</p>
            <p className="text-sm text-muted-foreground/60">
              {isCreator
                ? <>Share the code <span className="text-primary font-mono">{roomCode}</span> with someone to start chatting</>
                : "Say hello to start the conversation!"}
            </p>
          </div>
        )}

        {messages.map((message) => {
          const isOwn = message.sender === username;
          return (
            <div
              key={message.id}
              className={`flex ${isOwn ? "justify-end" : "justify-start"} animate-slide-up`}
            >
              <div className={`message-bubble ${isOwn ? "message-sent" : "message-received"}`}>
                {!isOwn && (
                  <p className="text-xs text-primary font-medium mb-1">{message.sender}</p>
                )}
                <p className="break-words">{message.text}</p>
                <p className={`text-xs mt-1 ${isOwn ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                  {formatTime(message.timestamp)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="glass-strong border-t border-border/50 p-4 sticky bottom-0">
        <div className="flex gap-3 max-w-4xl mx-auto">
          <Input
            value={newMessage}
            onChange={(event) => setNewMessage(event.target.value)}
            onKeyDown={handleKeyPress}
            placeholder="Type a message..."
            className="flex-1 h-12 glass border-border/50 focus:border-primary"
            maxLength={500}
          />
          <Button
            onClick={handleSend}
            disabled={!newMessage.trim()}
            aria-label="Send message"
            className="h-12 px-6 bg-gradient-to-r from-primary to-accent hover:opacity-90 disabled:opacity-50"
          >
            <Send className="w-5 h-5" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ChatRoom;
