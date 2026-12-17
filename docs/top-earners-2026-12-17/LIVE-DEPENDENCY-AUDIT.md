# Read-only dependency audit — 17 December 2026

SELECT-only inspection confirmed the following definitions. This is evidence, not an installation script.

## Community board
`public.get_worker_ranking_board(p_community_id uuid DEFAULT NULL)` is a stable invoker PL/pgSQL wrapper: reject null `auth.uid()`, then return `admin_private.get_worker_ranking_board(p_community_id)`.

Its private implementation is stable SECURITY DEFINER with `search_path=public`:
- Reject null `auth.uid()`.
- Count `workers WHERE user_id=auth.uid()::text`; reject unless exactly one.
- Load that session worker; take `me.communities::text[]`.
- Optional supplied community must belong to that array (the new earnings read supplies no community).
- Pool uses `w.communities::text[] && comms`, and either the own worker or `coalesce(w.is_active,false)` plus `coalesce(w.approval_status,'approved')='approved'`.
- Ratings include only rows whose booking is completed and belongs to that worker.
- Return rank, worker_id, full_name, photo_url, avg_rating, ratings_count, is_me. Rank uses existing priority score, average and ratings count. The earnings read does not modify this order or function.

## Authoritative ledger
`public.get_my_earnings` reads `public.worker_earnings`, returns recorded `earning_inr`, service_earning_inr, tip_inr, platform_fee_inr, completed_at and settlement metadata. Only the aggregate amount is reused; settlement metadata is never returned by the new board.

Live types: earning_inr integer; booking_id and worker_id uuid; completed_at timestamptz; status text. Booking completed_at is timestamptz.

Live constraints include `UNIQUE(booking_id)`, `CHECK(earning_inr > 0)` and status domain: awaiting_payout, prepared, processing, paid, failed, held, reversed, settled_offline. All except reversed remain earnings, irrespective of transfer completion. Unknown states fail closed.

Live indexes include unique worker_earnings booking_id and `performance_completed_worker ON bookings(worker_id,completed_at) WHERE status='completed'`.

Ledger RLS is enabled: authenticated access is Admin-read only through `has_role(auth.uid(),'admin')`; service_role has its existing all-access policy. The client therefore never queries peer ledger rows directly. The public board is invoker-rights and executable by authenticated/service_role; its private implementation is definer-rights and executable by authenticated. The staged earnings definer grants only authenticated execution, validates `auth.uid()`, and obtains the pool from that existing verified board before aggregating.

The new RPC did not exist. No live rows, bank details, payout identifiers or worker identities are reproduced here. Installation still requires owner approval, dependency recheck and real authorized-session verification.