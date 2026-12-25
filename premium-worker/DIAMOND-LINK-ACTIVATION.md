# Existing Lounge account linking (not activated)

The settings UI recognizes only the verified signed-in member's DIAMOND claims and
keeps Link disabled pending this controlled migration. Never substitute a Google
or email provider or identify a member by matching an address or display name.

Activation checklist:
1. Register the first-party client and exact redirect
   https://diamond-lounge.pages.dev/account-linking.html?diamond_link_callback=1
   using the DIAMONDCloud registry. Use a dedicated callback with no wildcard.
   Obtain the exact issuer, JWKS, audience, endpoints and client credentials.
2. Add authenticated same-origin start and completion routes using
   diamond-link.mjs and diamond-link-firestore.mjs. Verify Firebase ID tokens
   against Google's public keys with exact project audience/issuer, current
   auth_time (5 min), subject, disabled/revoked state, and nonanonymous status.
   Reject tokens from other projects. Prompt explicit reauthentication. Exchange
   the server-held PKCE verifier, code, and exact redirect URI; validate the
   signed DIAMOND ID token signature against issuer JWKS, algorithm, exp, iat,
   aud, nonce, issuer and verified account subject. Check userinfo sub against
   signed subject. Never accept browser-supplied claims or an access token alone.
3. Deploy service-account-only Firestore collections diamondLinkChallenges,
   diamondLinkSubjects, diamondLinkUids. Explicitly deny all client reads/writes;
   enable bounded expiration cleanup for unused challenges; never log tokens or
   verifier values. Atomic exists:false create of both inverse mappings prevents
   conflicting identities. Verify existing deterministic d_UID via Firebase Admin
   account lookup AND durable existing Lounge account/history index before bind.
4. Move all ordinary DIAMOND sign-in onto the same server-verified OAuth exchange
   and registry resolveOrReserve. Drain prior deterministic-token mint route and
   token lifetime before accepting a linking operation, to prevent race/account
   duplication; do not allow older clients or alternate issuers to bypass this.
   Preserve existing Firebase UID and Lounge profile name/history. Existing
   owner authorization checks rely on Google provider: explicitly preserve
   reviewed trusted original UID-based owner authority without email matching.
5. Run actual Firestore emulator transaction/conflict and OAuth adversarial tests,
   then service-account integration in a disposable project. Only enable the
   visible link action after readiness. On callback prove current Firebase
   ownership again; the OAuth redirect must not replace the current user/session.
   A normal later DIAMOND login should mint custom token for the mapped UID.
6. Unlink requires verified remaining native login method and fresh
   reauthentication; revoke sessions, remove both mappings atomically, and
   design a safe detached subject state to prevent silently creating another
   identity. Keep unlink disabled until this separately passes.

Current tests use synthetic in-memory adapters only. No production account,
rules, provider, registry, callback, or credentials were changed.

## Implemented separately, still not activated

Actual server cryptographic adapters and routes now exist. Live metadata identifies
the cryptographic issuer as https://diamondbot.pages.dev/api/auth, even though
authorization, token, key and userinfo URLs are on DIAMONDCloud. Do not change iss
because the user-facing destination changed. Firebase proof uses exact project,
Google securetoken public keys, RS256, age, auth_time, non-guest, account lookup
and validSince revocation checks; Cloud proof uses exact issuer/audience, signature,
nonce, expiration, signed verified-account claim and userinfo subject.

The same-origin Pages /api/diamond-identity/secure/[action] route and Worker require
the private service binding, high-entropy DIAMOND_SECURE_LINK_BRIDGE_SECRET on both
runtimes, and DIAMOND_SECURE_LINK_RATE_LIMITER binding (bounded, no paid service
without approval). Pages computes a salted HMAC rate key from the client IP.
No browser password reaches the identity bridge.

New standard login uses a browser-bound five-minute HttpOnly SameSite cookie,
server-generated PKCE and one-use state+nonce; returns a signed Firebase token
for the registry's UID. Existing Lounge profile name is retained. The old
access-token-only bridge stops minting when the secure login gate is enabled.
Link UI remains disabled until the separate binding gate is activated. The
existing Firebase login must be within five minutes; a signed existing DIAMOND
subject cannot attach a different subject. Server checks both legacy UID and
existing Lounge profile, and Firestore rules deny direct registry client access.

Register exact callbacks for the new first-party DIAMOND_SECURE_LINK_CLIENT_ID:
- https://diamond-lounge.pages.dev/login.html?diamond_secure_callback=1
- https://diamond-lounge.pages.dev/account-linking.html?diamond_link_callback=1
No wildcard. Use actual registered test client and isolated test account.
Verify service-account identitytoolkit Admin scope, existing-user lookup response
semantics, Firestore emulator rules, and production permission constraints.

Set DIAMOND_SECURE_LINK_READY=1 only after verified deployment, rate controls and
coordinated sign-in transition. This enables secure normal login while
DIAMOND_SECURE_LINK_BIND_READY remains unset and closes the legacy bearer bridge.
Drain the prior custom-token mint lifetime (minimum 1h), inventory existing
deterministic Firebase UIDs and profiles, and verify restored accounts and
rollback. After verifying founder and member role continuity, set
DIAMOND_SECURE_LINK_BIND_READY=1. Once bindings exist, never roll back to the old
deterministic bearer mint; rollback can disable linking while preserving mapped login.

Founder security rules originally depend on Google provider; explicitly test
linked custom-token sign-in role behavior, never grant by email matching. Do not
activate before this review. The branch contains actual RSA/Ed25519 synthetic
signed two-identity tests, atomic REST race tests and browser fixtures, but real
issuer registration, Firestore/admin integration, internal secrets/rate binding
and real account verification remain activation gates.

## Revised additive rollout (supersedes the earlier blanket legacy disable plan)

Exact staged public client ID:
d11ad08b6574ac9636e6fbe66fad5ba7abe349db68ff3399b7464fcefa1f92bf.
Cloud registry branch authorizes only this ID and the two exact callbacks;
Bot migration stages this ID disabled. Existing four clients remain untouched.
Do not activate the new client, callback, grants, or any real member link until
reviewed. Coordinate separate Site Chat migration numbering.

1. Prepare Worker/Pages version with all link flags off and normal sign-in
   unchanged. Existing Firebase Worker secret names FIREBASE_API_KEY and
   FIREBASE_SERVICE_ACCOUNT_JSON were confirmed via provider metadata, but
   their IAM scope and write permission remain unknown (secret values unread).
   A private, default-disabled operator-only probe was added. Only a high-entropy
   DIAMOND_SECURE_LINK_PREFLIGHT_SECRET and separate
   DIAMOND_SECURE_LINK_PREFLIGHT_ENABLED=1 can call
   POST /diamond-identity/internal/link-preflight. It uses synthetic nonexistent
   UID and Firestore document names and IAM testIamPermissions; outputs only
   capability booleans and missing permission names. Run on a reviewed isolated
   Worker version with inherited credentials, then retire the preflight flag.
   The existing project must match the service credential project. Required
   firebaseauth.users.get and datastore.entities get/create/update/delete.
   A missing permission or failed probe blocks activation; do not grant
   broad administrator roles.
2. Verify Firestore emulator rules with the actual rules file and synthetic
   auth fixtures, real service API permissions, free usage limits and a
   disposable deployment. Current machine lacks Java/Firestore emulator and
   real service credential values; synthetic signed and atomic REST tests pass.
   New collection rules explicitly deny all clients; existing rules have no
   recursive broad match. Add an operator-approved bounded cleanup for expired
   abandoned challenge records; no billable TTL service without approval.
3. Once private service binding and ingress secret are set and rate limiter
   capacity is verified, deploy the compatible legacy reservation code first.
   Enable DIAMOND_SECURE_LINK_RESERVE_LEGACY=1; it continues existing bearer
   sign-in, but may only reserve/mint exactly its own old deterministic UID.
   It never resolves a mapped nonlegacy UID. Existing same mapping uses two
   bounded reads and no writes; first-time subject uses atomic two-document
   reservation. Verify actual legacy sign-in with a synthetic test account and
   record deployed effective time in DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE.
   Drain at least 1 hour from that time before binding any different existing UID.
   No blanket rejection of all existing sign-ins during drain.
4. Register reviewed exact two callback paths, enable the new client only after
   issuer/gateway review, and set DIAMOND_SECURE_LINK_CLIENT_ID to the registered
   ID. Set DIAMOND_SECURE_LINK_READY=1 but leave DIAMOND_SECURE_LOGIN_DEFAULT unset;
   existing sign-in remains default, and only explicit
   /login.html?diamond_secure_pilot=1 selects new server-managed flow. Verify
   successful new public sign-in/callback with a disposable identity, wrong
   callback/nonce/audience, replay, normal login preserving UID and legacy login
   continuity. Do not require repeated sign-in or force all users to switch.
5. Set DIAMOND_SECURE_LOGIN_DEFAULT=1 only after successful real pilot.
   New sign-in becomes normal default; old cached clients can still mint old
   deterministic UIDs, never mapped nonlegacy UIDs. For such a mapped member
   old cached sign-in returns an explicit secure-login-required error, not a
   different account or unsafe fallback.
6. Only after reviewed founder role continuity and 1h legacy reservation drain,
   set DIAMOND_SECURE_LINK_BIND_READY=1. The server independently checks readiness,
   compatible reservation active, new default active and elapsed timestamp
   before enabling links. Existing Firebase account value and native login
   remain; an already separate legacy DIAMOND Lounge member cannot silently
   merge. After links exist, rollback can set the bind gate off but must retain
   registry-backed normal sign-in and deterministic-only legacy reservation.

## Actual production compatibility checkpoint

Exact canonical main bef64c21ca42a8876c268c000f289303c2f81ba8 and Worker
583b7ba9-d629-4098-a800-b3ee74afd55e deployed deterministic reservation at
2026-12-25T16:14:39.904593Z. Earliest compatible old-token drain cutoff
2026-12-25T17:14:39.904593Z. Actual service credentials capability probe passed
with no missing permissions: Firestore synthetic nonexistent document 404,
Firebase Admin synthetic absent UID lookup 200, IAM testIamPermissions 200.
Temporary operator secrets removed. Actual Firestore rules deployment compiled
and released; local full-source emulator denied all private registry client reads
and writes, public synthetic negative probes return 403. Original compatibility
route preserved deterministic UID in full signed synthetic Worker test.

0034 remains disabled, secure readiness and link-start return 503. No real
member link occurred. Before proceeding verify provider version history has
continuously kept compatible reservation active during the full drain. Set
DIAMOND_SECURE_LINK_REGISTRY_REQUIRED=1 before allowing any mapped nonlegacy UID.

## Existing-member opt-in verification (no duplicate identity)

Never send an account-linking member to the ordinary sign-in pilot. If their
DIAMOND subject has never signed into Lounge, normal login could create a
deterministic separate Firebase UID, making the desired account link impossible.
Use only the already signed-in Lounge settings route
https://diamond-lounge.pages.dev/account-linking.html?diamond_link_pilot=1.

After the recorded continuous reservation drain and exact issuer client review,
enable DIAMOND_SECURE_LINK_READY=1 and DIAMOND_SECURE_LINK_CHECK_READY=1 only.
Keep DIAMOND_SECURE_LOGIN_DEFAULT=0 and DIAMOND_SECURE_LINK_BIND_READY=0. Ordinary
new login-start/complete is explicitly rejected while default is off. Existing
legacy login continues its deterministic reservation. The check-only actions
require fresh existing Firebase ownership, server-held PKCE/nonce, exact issuer
signature/audience/userinfo, and a read-only collision/legacy UID check. They
create/consume temporary private challenge state only, never bind a subject or
mint a Firebase account. Return a five-minute one-use owner-bound confirmation
proof, kept only in browser memory. The settings page remains open and polls
readiness without registry writes.

After successful eligible verification by the authorized member, and reviewed
runtime/role continuity, enable secure default and registry-required/binding
gates while leaving check gate enabled. The settings page exposes Confirm Link
DIAMOND ID, and the member explicitly clicks it. Confirmation verifies existing
Firebase ownership again, consumes the owner-bound proof exactly once, rechecks
both mapping directions and deterministic Firebase/profile collisions, then
atomically binds subject to the existing UID. No repeated DIAMOND OAuth within
proof validity; stale Firebase proof requires only existing provider reauth.
No profile/history rewrite and no silent account merge. If an existing separate
DIAMOND Lounge account is discovered, reject and explain; do not create/merge IDs.
Production one-stage direct link-start/link-complete is disabled; ordinary
settings uses the same check+confirm sequence once linking is enabled.
