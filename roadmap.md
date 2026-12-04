# Chat-history persistence

- [x] Add the v2 cloud client dependency.
- [x] Add guarded anonymous history access without modifying generated connection files, tables, or policies.
- [x] Merge the latest 100 cloud messages with local history and save sent/received messages best-effort.
- [x] Verify history rules (5 passing tests), anonymous cloud writes/readback, fresh-browser UI restore, and the preview build.
- [ ] Verify two-peer message exchange; blocked by the existing PeerJS join timing out in the browser environment. PeerJS code remains unchanged.