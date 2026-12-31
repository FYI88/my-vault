import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOtp, otpCode } from '../src/otp.mjs';

const KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // RFC 6238's "12345678901234567890"

test('one-time codes match the RFC 6238 vectors', async () => {
  const otp = parseOtp(`otpauth://totp/Example:alex?secret=${KEY}&digits=8`);
  for (const [seconds, code] of [[59, '94287082'], [1111111109, '07081804'], [1234567890, '89005924'], [20000000000, '65353130']]) {
    assert.equal(await otpCode(otp, seconds * 1000), code);
  }
});

test('setup keys are accepted as sites print them', async () => {
  const spaced = parseOtp(' gezd gnbv gy3t qojq gezd gnbv gy3t qojq ');
  assert.equal(await otpCode(spaced, 59000), '287082');
  assert.equal(parseOtp(`otpauth://totp/x?secret=${KEY}&algorithm=SHA256&period=60`).hash, 'SHA-256');
});

test('unusable setup keys are refused instead of giving wrong codes', () => {
  for (const bad of ['', 'short', 'has-0-and-1-8-9', 'otpauth://hotp/x?secret=' + KEY, 'otpauth://totp/x', `otpauth://totp/x?secret=${KEY}&digits=40`]) {
    assert.equal(parseOtp(bad), null, bad);
  }
});
