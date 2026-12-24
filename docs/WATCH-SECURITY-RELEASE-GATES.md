# Watch security and storage deployment gates

The Lounge UI separates private in-memory activity records from shared room records, authenticates the current Firebase member and rejects anonymous sharing. Shared records use existing participant and owner UID keys. The UI never writes or deletes a shared document for personal deployment.

The staged Firestore rule source hardening adds the existing `isMemberAccount()` check to shared Watch videos and activities and requires `localOnly == false` on stored room activity records. Existing room participant read access and owner cleanup after leaving are retained. This is source-only until a reviewed production Firebase rules publish; Cloudflare Pages deployment does not publish Firestore rules. An isolated demo-project emulator workflow tests anonymous/localOnly denial, valid ownership, unrelated member denial, participant reads, and owner cleanup.

## Pending release actions
- Independently review rule compatibility with legitimate member auth and current room documents; verify the isolated emulator run.
- Obtain explicit approval for production Firebase rules publication and an authorized minimal test, without touching real member data unnecessarily.
- Keep actual upload/download unavailable until DIAMOND-owned private binary storage, scoped identity/membership ACL, per-file validation/retention and recovery gates in `SECURE-MEMBER-ATTACHMENTS.md` pass.
- Keep YouTube and YouTube Music cards official links only. No protected external music/video player, download, reconstruction or proxying. An in-card search field opens official results; an official metadata API is not configured.
