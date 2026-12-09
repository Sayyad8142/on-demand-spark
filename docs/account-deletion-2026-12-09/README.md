# W09-06 secure account-deletion request — staged, not applied

The Worker phone now calls only `request_worker_account_deletion` with no worker/auth ID. It no longer deletes a worker row, calls `supabase.auth.admin`, signs out on failure, or claims immediate deletion. A successful request is displayed as pending; active bookings, outstanding earnings, missing server support and failures remain distinct.

## Admin/backend ownership

1. Review and test `001_account_deletion_requests.sql` on an isolated shared-database copy. It creates an Admin-readable request queue, own-session request/status RPCs and an audited Admin review RPC. Grants and RLS deny direct worker table writes.
2. The request and Admin approval both refuse active bookings and non-final payouts. Final statuses currently treated as settled are `paid`, `reversed`, `cancelled`; Admin must reconcile this set with the authoritative payout state machine before applying.
3. Approval only marks a request approved. Build the actual deletion executor in the Admin/backend project using a verified service identity. Immediately before action, repeat the booking/payout checks, turn availability OFF, stop dispatch/notifications, detach or anonymise only data legally permitted, preserve booking/payout/audit records, then delete the auth identity. Return `completed` only after the server confirms every required step.
4. Admin must provide translated queue/review screens and an audit history. Workers never approve their own request and cannot name another account.
5. Production migration, executor deployment and any real account deletion require separate owner approval and recoverable-backup evidence.

## Verification gates

Test two simultaneous requests (one open request), another account cannot read/change the request, active booking refusal, every non-final payout status refusal, Admin-only review, stale approved request revalidation, rollback, and executor failure without data loss. No live database or account was touched from the Worker project.
