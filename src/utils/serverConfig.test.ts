import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeServerBaseUrl, validateServerUrlForPage } from './serverConfig';

test('normalizeServerBaseUrl trims trailing slash and prepends http when missing', () => {
  assert.equal(normalizeServerBaseUrl(''), '');
  assert.equal(normalizeServerBaseUrl('192.168.1.10:3000/'), 'http://192.168.1.10:3000');
  assert.equal(
    normalizeServerBaseUrl('https://example.run.app/online/lobby?foo=1'),
    'https://example.run.app',
  );
});

test('validateServerUrlForPage blocks http custom server on https page', () => {
  const res = validateServerUrlForPage(
    'http://192.168.1.10:3000',
    'https:',
    'https://app.example.com',
  );
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.error, /menyekat sambungan http:\/\//i);
  }
});

test('validateServerUrlForPage allows https custom server on https page and empty reset', () => {
  assert.deepEqual(
    validateServerUrlForPage('', 'https:', 'https://app.example.com'),
    { ok: true, normalized: '' },
  );
  assert.deepEqual(
    validateServerUrlForPage('https://app.example.com/', 'https:', 'https://app.example.com'),
    { ok: true, normalized: '' },
  );
  assert.deepEqual(
    validateServerUrlForPage('https://other.example.com', 'https:', 'https://app.example.com'),
    { ok: true, normalized: 'https://other.example.com' },
  );
});

test('validateServerUrlForPage allows http LAN server on http page', () => {
  assert.deepEqual(
    validateServerUrlForPage('192.168.1.25:3000', 'http:', 'http://localhost:3000'),
    { ok: true, normalized: 'http://192.168.1.25:3000' },
  );
});

test('validateServerUrlForPage rejects unsupported protocols', () => {
  const res = validateServerUrlForPage('ftp://192.168.1.10', 'http:', 'http://localhost:3000');
  assert.equal(res.ok, false);
});
