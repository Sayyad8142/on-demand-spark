import { z } from 'zod/mini';

// Exactly the existing client input rules; server authentication remains authoritative.
export const phoneSchema = z.string().check(
  z.regex(/^[6-9]\d{9}$/, 'Invalid phone number. Must be 10 digits starting with 6-9'),
  z.length(10, 'Phone number must be exactly 10 digits'),
);
export const nameSchema = z.string().check(
  z.trim(),
  z.minLength(2, 'Name must be at least 2 characters'),
  z.maxLength(100, 'Name must not exceed 100 characters'),
  z.regex(/^[a-zA-Z\s]+$/, 'Name can only contain letters and spaces'),
);