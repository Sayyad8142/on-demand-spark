# Production OTP registration correction

- [x] Confirm production OTP success and absent worker-bank-onboarding endpoint/preflight 404; inspect current fresh-OTP and mandatory-bank RPCs.
- [x] Route server-confirmed fresh applicants directly to mandatory bank registration; preserve verified-session retries and accurate multilingual eligibility errors.
- [ ] Final full-suite rerun in progress; earlier full run 3,529 passed, latest affected tests 53 passed. Mobile/desktop and three-language recovery checks passed; independent review found no critical/high defects.
- [x] Publish corrected Worker revision 7d48fdcb and verify the actual custom-domain version, live registration page, and isolated full registration/recovery journeys.
