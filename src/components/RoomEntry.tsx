import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Heart, Users, ArrowRight, Sparkles, Loader2 } from "lucide-react";
import { createPersistentRoom, getRoomStatus } from "@/lib/rooms";
import { supabase } from "@/integrations/supabase/history-client";
import { toast } from "sonner";

interface RoomEntryProps {
  onJoinRoom: (roomCode: string, username: string, isCreator: boolean) => void;
}

const RoomEntry = ({ onJoinRoom }: RoomEntryProps) => {
  const [mode, setMode] = useState<"choice" | "create" | "join">("choice");
  const [roomCode, setRoomCode] = useState("");
  const [username, setUsername] = useState("");
  const [pendingAction, setPendingAction] = useState<"create" | "join" | null>(null);

  const handleCreate = async () => {
    if (!username.trim()) {
      toast.error("Please enter your name");
      return;
    }

    setPendingAction("create");
    try {
      const { code } = await createPersistentRoom(supabase, username.trim());
      onJoinRoom(code, username.trim(), true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create room. Please try again.");
    } finally {
      setPendingAction(null);
    }
  };

  const handleJoin = async () => {
    const name = username.trim();
    const code = roomCode.trim().toUpperCase();
    if (!name) {
      toast.error("Please enter your name");
      return;
    }
    if (code.length !== 6) {
      toast.error("Please enter a valid 6-character room code");
      return;
    }

    setPendingAction("join");
    const status = await getRoomStatus(supabase, code);
    setPendingAction(null);

    if (status === "not-found") {
      toast.error("Room not found. Check the code.");
      return;
    }
    if (status === "dismissed") {
      toast.error("This room has been dismissed.");
      return;
    }
    if (status === "unavailable") {
      toast.error("Could not check the room. Please try again.");
      return;
    }

    onJoinRoom(code, name, false);
  };

  const busy = pendingAction !== null;

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Candle-lit ambience: warm glow orbs and drifting hearts */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[28rem] h-[28rem] bg-primary/25 rounded-full blur-3xl animate-pulse-slow" />
        <div className="absolute bottom-0 -right-20 w-96 h-96 bg-accent/20 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: "2s" }} />
        <div className="absolute bottom-1/4 -left-24 w-72 h-72 bg-orange-500/10 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: "3.5s" }} />
        <Heart className="absolute top-[12%] left-[10%] w-6 h-6 text-primary/40 fill-primary/30 animate-float" />
        <Heart className="absolute top-[20%] right-[12%] w-4 h-4 text-accent/50 fill-accent/30 animate-drift" style={{ animationDelay: "1.2s" }} />
        <Heart className="absolute bottom-[16%] left-[16%] w-5 h-5 text-rose-300/35 fill-rose-300/20 animate-drift" style={{ animationDelay: "2.4s" }} />
        <Heart className="absolute bottom-[26%] right-[8%] w-7 h-7 text-primary/30 fill-primary/20 animate-float" style={{ animationDelay: "0.8s" }} />
        <Sparkles className="absolute top-[38%] left-[6%] w-4 h-4 text-rose-200/40 animate-drift" style={{ animationDelay: "1.8s" }} />
        <Sparkles className="absolute top-[10%] right-[30%] w-4 h-4 text-amber-200/40 animate-float" style={{ animationDelay: "2.8s" }} />
      </div>

      <div className="w-full max-w-md min-w-0 relative z-10">
        {/* Logo */}
        <div className="text-center mb-8 animate-slide-up">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full glass-strong mb-5 gradient-border shadow-[0_0_50px_hsl(350_89%_55%/0.45)]">
            <Heart className="w-9 h-9 text-primary fill-primary animate-heartbeat" />
          </div>
          <h1 className="text-5xl font-display italic font-semibold gradient-text mb-2 pb-1">QuickChat</h1>
          <p className="text-muted-foreground font-display italic text-lg">A private little room, just for two hearts</p>
        </div>

        {/* Main Card */}
        <div className="glass-strong gradient-border rounded-[2rem] p-7 sm:p-8 animate-slide-up" style={{ animationDelay: "0.1s" }}>
          {mode === "choice" && (
            <div className="space-y-4">
              <Button
                onClick={() => setMode("create")}
                className="w-full h-14 rounded-2xl text-base font-semibold tracking-wide bg-gradient-to-r from-primary to-accent glow-button"
              >
                <Sparkles className="w-5 h-5 mr-2" />
                Create Room
              </Button>
              <Button
                onClick={() => setMode("join")}
                variant="secondary"
                className="w-full h-14 rounded-2xl text-base font-semibold tracking-wide glass hover:bg-secondary/80 hover:border-primary/40 transition-colors"
              >
                <Users className="w-5 h-5 mr-2" />
                Join Room
              </Button>
            </div>
          )}

          {mode === "create" && (
            <div className="space-y-6">
              <button
                onClick={() => setMode("choice")}
                disabled={busy}
                className="text-muted-foreground hover:text-foreground transition-colors text-sm disabled:opacity-50"
              >
                ← Back
              </button>

              <div className="space-y-4">
                <div>
                  <label className="text-sm text-rose-200/80 mb-2 block">Your Name</label>
                  <Input
                    placeholder="Enter your name"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-12 rounded-xl glass romantic-input border-border/50 focus:border-primary placeholder:text-muted-foreground/60"
                    maxLength={20}
                    disabled={busy}
                  />
                </div>

                <Button
                  onClick={() => void handleCreate()}
                  disabled={busy}
                  className="w-full h-12 rounded-2xl text-base font-semibold tracking-wide bg-gradient-to-r from-primary to-accent glow-button"
                >
                  {pendingAction === "create" ? (
                    <><Loader2 className="w-5 h-5 mr-2 animate-spin" />Creating Room...</>
                  ) : (
                    <>Create & Get Code<ArrowRight className="w-5 h-5 ml-2" /></>
                  )}
                </Button>
              </div>
            </div>
          )}

          {mode === "join" && (
            <div className="space-y-6">
              <button
                onClick={() => setMode("choice")}
                disabled={busy}
                className="text-muted-foreground hover:text-foreground transition-colors text-sm disabled:opacity-50"
              >
                ← Back
              </button>

              <div className="space-y-4">
                <div>
                  <label className="text-sm text-rose-200/80 mb-2 block">Your Name</label>
                  <Input
                    placeholder="Enter your name"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-12 rounded-xl glass romantic-input border-border/50 focus:border-primary placeholder:text-muted-foreground/60"
                    maxLength={20}
                    disabled={busy}
                  />
                </div>

                <div>
                  <label className="text-sm text-rose-200/80 mb-2 block">Room Code</label>
                  <Input
                    placeholder="Enter 6-character code"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    className="h-14 rounded-xl glass romantic-input border-border/50 focus:border-primary font-mono text-center text-2xl tracking-[0.35em] text-rose-100 placeholder:text-base placeholder:tracking-normal placeholder:text-muted-foreground/60"
                    maxLength={6}
                    disabled={busy}
                  />
                </div>

                <Button
                  onClick={() => void handleJoin()}
                  disabled={busy}
                  className="w-full h-12 rounded-2xl text-base font-semibold tracking-wide bg-gradient-to-r from-primary to-accent glow-button"
                >
                  {pendingAction === "join" ? (
                    <><Loader2 className="w-5 h-5 mr-2 animate-spin" />Checking Room...</>
                  ) : (
                    <>Join Room<ArrowRight className="w-5 h-5 ml-2" /></>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-muted-foreground/60 text-sm mt-6 animate-slide-up" style={{ animationDelay: "0.2s" }}>
          No account needed · Just a code between you two
        </p>
      </div>
    </div>
  );
};

export default RoomEntry;
