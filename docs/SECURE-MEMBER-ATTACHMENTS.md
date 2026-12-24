# Secure member attachments (implementation gate)

The Lounge text composer currently keeps file uploads unavailable. This is deliberate:
the production Firebase client has Firestore and Auth, but no configured Storage
bucket or member-scoped attachment service. The existing upload rules are not a
private-chat authorization contract. DIAMONDCloud currently has a private,
loopback-only storage/control-plane foundation; it is not a production binary
asset service.

## Required interface

The future backend is DIAMOND-managed storage, with a reversible provider adapter
during migration. A binary upload must not be a public URL or a data URL embedded
in chat history. The API uses an opaque attachment ID and a short-lived signed
upload/read token. Clients do not nominate their own sender UID, role or scope.

1. POST `/attachments/init`: Authorization: Firebase ID token verified against
   the actual Lounge Firebase project (issuer, audience, expiry, signature);
   reject anonymous accounts for regular chat. Resolve the requested public
   channel, created-server channel or DM against existing server-side membership,
   block status and current write permissions. Return a random attachment ID,
   an upload token scoped to that member and conversation, and the enforced size
   and MIME type limits.
2. PUT binary bytes directly to private storage via the scoped token. Enforce
   actual byte limits before allocation, verify content type from bytes, reject
   executable content, and keep the object quarantined. No public bucket or
   reusable static download URL.
3. Finalize only after length/type/hash verification and required malware
   screening; reject unexpected or incomplete objects. Return attachment metadata,
   not the underlying provider object key.
4. The member reviews the local preview and explicitly sends a normal message
   referencing the ready attachment ID. Server verifies same sender, same scope,
   ready state, TTL, and message-write permission. Do not upload or send on picker
   dismissal; retries must be idempotent.
5. GET attachment metadata/download requires a current authenticated member and
   current read permission for that exact message; a revoked/blocked member must
   not obtain a fresh token. Expiring read URLs are single-purpose and not indexed.
6. Delete expired unattached objects; retention follows existing message deletion
   policy. Log opaque IDs and outcome only, never file data, browser secrets or
   signed URLs. Backup/restore must preserve attachment-to-message ACL and tests.

## Release acceptance

- Demonstrate actual authorized upload/download of a benign synthetic picture,
  document and video without production member data.
- Prove a signed-out visitor, anonymous guest, other DM participant outside the
  target thread, nonmember of a created server, blocked member and expired
  token cannot read or write attachments. Verify scope mismatch and token replay
  fail.
- Verify cancel, network interruption, invalid type, over-limit, revoked access,
  duplicate finalize and orphan cleanup; no object becomes public.
- Upload is available only after secure storage and the service contract are
  independently deployed, confirmed healthy, quota-aware, and authorized.
  Until then the plus menu must say unavailable for members, not falsely demand
  sign-in or open a picker that discards the selected file.

The separate Diamond AI User Studio offers existing explicitly selected still
image/frame analysis and local video tools; it is not generic message attachment
storage.
