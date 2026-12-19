# Score History safety candidate

All SQL here is staged only, never auto-deployed. Owner/Admin installation approval is separate from implementation approval. Preserve official scoring/cadence and isolate history-only failures from original worker/booking writes. The v1 coverage fields are additive; unknown/partial periods are never verified zero. Why: this is a shared production database with critical booking trigger chains.
