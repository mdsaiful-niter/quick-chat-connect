# Persistent rooms

- [x] Create persistent rooms, backfill existing room codes, and add the guarded dismiss action.
- [x] Validate room creation and joining before entry, with collision retries and clear errors.
- [x] Keep chat usable without a peer connection; poll history and room status every 3 seconds.
- [x] Add participant dismissal with confirmation while leaving remains non-destructive.
- [x] Add room-logic tests, run all tests and the automatic build, and verify the main browser flow.
- [ ] Verify two-peer message exchange; the existing PeerJS browser connection previously timed out.