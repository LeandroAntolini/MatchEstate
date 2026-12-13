import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskBrazilianPhoneInput, visibleCreci } from '../src/lib/utils';

test('phone input masks progressive Brazilian numbers and strips country code for display', () => {
  assert.equal(maskBrazilianPhoneInput('27999990000'), '(27) 99999-0000');
  assert.equal(maskBrazilianPhoneInput('+55 (27) 99999-0000'), '(27) 99999-0000');
  assert.equal(maskBrazilianPhoneInput('27'), '(27');
  assert.equal(maskBrazilianPhoneInput(''), '');
});

test('placeholder CRECI is hidden while a real number remains visible', () => {
  assert.equal(visibleCreci('1234'), '');
  assert.equal(visibleCreci('ES-1234'), '');
  assert.equal(visibleCreci('ES 12345'), 'ES 12345');
  assert.equal(visibleCreci(null), '');
});
