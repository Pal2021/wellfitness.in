import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveOAuthOrigin } from './oauthOrigin.js';

test('same-site OAuth leaves an independently hosted REST API unchanged', () => {
  const api = 'https://existing-backend.code.run/api';
  assert.equal(resolveOAuthOrigin('https://mcp.wellfitness.in', api, 'https://www.wellfitness.in'), 'https://mcp.wellfitness.in');
  assert.equal(api, 'https://existing-backend.code.run/api');
});

test('existing API-origin fallback and local development remain supported', () => {
  assert.equal(resolveOAuthOrigin('', 'https://api.example.test/api', 'https://wellfitness.test'), 'https://api.example.test');
  assert.equal(resolveOAuthOrigin(undefined, '/api', 'https://wellfitness.test'), 'https://wellfitness.test');
  assert.equal(resolveOAuthOrigin(undefined, 'http://localhost:8080/api', 'http://localhost:5173'), 'http://localhost:8080');
});

test('rejects insecure, credential-bearing or non-origin OAuth configuration', () => {
  for (const value of ['http://api.wellfitness.in', 'https://api.wellfitness.in/', 'https://api.wellfitness.in/oauth2',
    'https://user:password@api.wellfitness.in', 'https://api.wellfitness.in?x=1', 'https://api.wellfitness.in#x', 'javascript:alert(1)']) {
    assert.throws(() => resolveOAuthOrigin(value, '/api', 'https://www.wellfitness.in'));
  }
});
