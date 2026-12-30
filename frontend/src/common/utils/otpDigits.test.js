import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOtpDigits } from './otpDigits.js';

test('autofill and pasted verification codes populate all six positions', () => {
  assert.deepEqual(applyOtpDigits(Array(6).fill(''), '1234567').digits, ['1','2','3','4','5','6']);
  assert.deepEqual(applyOtpDigits(Array(6).fill(''), '12 34-56').digits, ['1','2','3','4','5','6']);
});
test('partial codes, deletion and trailing paste preserve untouched digits', () => {
  assert.deepEqual(applyOtpDigits(['1','2','3','4','5','6'], '', 2).digits, ['1','2','','4','5','6']);
  assert.deepEqual(applyOtpDigits(['1','2','','','',''], '345678', 2), {digits:['1','2','3','4','5','6'], focus:5});
});
