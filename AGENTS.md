# Architecture rules
- Settings reads require an active caller and valid session; private attachment reads explicitly bind caller ownership or authorized parent-document access, retaining parent RLS to prevent unrelated-file disclosure.
- Author remote agent tools in `src/lib/mcp` with the MCP SDK and Vite plugin; the SDK owns the generated function.
- Remote agent tools use verified OAuth caller credentials and existing RLS only; expose selected read-only financial fields, never service-role or bank details.
- MCP division usage uses stored budget balances; requester attribution nets request movements and signed CA ledger entries, with commitments separate and revision reversals retained. Bounded complete reads must fail rather than silently truncate totals.
- Browser agent tools belong to the screen owning their controls and use shared actions plus fail-open, content-free telemetry.
- OAuth consent returns through the existing password and OTP login flow using one canonical local return-path validator; no new self-registration flow.
- CA submission checks server-aggregated availability (stored usage plus net ledger commitments) under ordered budget locks and parent-locked item writes; this prevents duplicate reservations and partial submissions.
- CA AI suggestions run only in an authenticated Edge Function using caller-scoped budget options and validated category IDs; model output is advisory, and terminal gateway access pauses persist server-side to prevent billed retries.- Segregation of duties is enforced by DB triggers: requesters/claimants never approve or pay their own CA/medical claim (super_admin exempt), admins approve only their division, new CAs start as draft; this keeps approvals independent of client calls.
- Privileged edge functions require OTP verified for the caller's current JWT session_id (recorded by verify-otp in audit_logs); password-only sessions cannot perform admin actions.
