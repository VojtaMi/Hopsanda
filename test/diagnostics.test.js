import test from 'node:test';
import assert from 'node:assert/strict';
import { browserName } from '../src/diagnostics.js';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546B';

test('výpis pozná prohlížeč i otevření uvnitř aplikace', () => {
  assert.equal(browserName(IOS + 'Version/18.1 Mobile/15E148 Safari/604.1'), 'Safari 18.1');
  assert.equal(browserName(IOS + 'CriOS/131.0.0.0 Mobile/15E148 Safari/604.1'), 'Chrome 131');
  assert.equal(browserName(ANDROID + ') AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'), 'Chrome 131');
  assert.equal(browserName(ANDROID + ') AppleWebKit/537.36 SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36'), 'Samsung Internet 27');
  assert.match(browserName(IOS + 'Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0]'), /aplikace: Messenger/);
  assert.match(browserName(IOS + 'Mobile/15E148 Instagram 350.0'), /Instagram/);
  assert.match(browserName(ANDROID + '; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36'), /uvnitř aplikace/);
  assert.match(browserName(IOS + 'Mobile/15E148'), /uvnitř aplikace/);
});
