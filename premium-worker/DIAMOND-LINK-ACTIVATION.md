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
