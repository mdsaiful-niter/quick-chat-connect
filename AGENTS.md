# Architecture

- Keep optional chat persistence in `chat-history.ts` with a guarded, anonymous `history-client.ts`; generated connection files must remain untouched, and cloud failures must never interrupt PeerJS or local storage.
- Select cloud history newest-first with a 100-row limit, then merge by message ID and sort oldest-first for display; duplicate inserts use conflict-ignore because the existing table permits inserts but not updates.