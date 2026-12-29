import { expect, it } from 'vitest';
import { z } from 'zod';
import { nameSchema, phoneSchema } from '../authInput';

const originalPhone = z.string().regex(/^[6-9]\d{9}$/, 'Invalid phone number. Must be 10 digits starting with 6-9').length(10, 'Phone number must be exactly 10 digits');
const originalName = z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name must not exceed 100 characters').regex(/^[a-zA-Z\s]+$/, 'Name can only contain letters and spaces');
it.each(['6000000000', '9999999999', '5000000000', '600000000', '60000000000', '6abcdefghi', '', null])('preserves phone validation and first error for %s', value => {
  const expected = originalPhone.safeParse(value); const actual = phoneSchema.safeParse(value);
  expect(actual.success).toBe(expected.success);
  if (expected.success && actual.success) expect(actual.data).toBe(expected.data);
  else if (!expected.success && !actual.success) expect(actual.error.issues[0].message).toBe(expected.error.issues[0].message);
});
it.each(['AB', '  AB  ', 'A', 'A'.repeat(100), 'A'.repeat(101), 'A1', 'A-B', '', null])('preserves name trimming, limits and first error for %s', value => {
  const expected = originalName.safeParse(value); const actual = nameSchema.safeParse(value);
  expect(actual.success).toBe(expected.success);
  if (expected.success && actual.success) expect(actual.data).toBe(expected.data);
  else if (!expected.success && !actual.success) expect(actual.error.issues[0].message).toBe(expected.error.issues[0].message);
});