# Architecture

- Keep chat persistence in `chat-history.ts` with a guarded, anonymous `history-client.ts`; generated connection files must remain untouched, and cloud history failures must never interrupt in-room local messaging or optional PeerJS delivery.
- Select cloud history newest-first with a 100-row limit, then merge by message ID and sort oldest-first for display; duplicate inserts use conflict-ignore because the existing table permits inserts but not updates.
- Keep persistent room operations in `rooms.ts`: creation must succeed before entry, join checks reject missing or dismissed rooms, and any participant may dismiss only through the guarded RPC.
- Treat PeerJS as a background bonus, never a gate for entry or sending; poll cloud history and room status every 3 seconds, and leave dismissal—not the leave button—as the only destructive room action.