import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { assertSafeUrl, isBlockedAddress } from '../src/services/urlSafety.js';

const fakeDns = (...addresses) => async () => addresses.map((address) => ({ address }));

afterEach(() => {
  delete process.env.ALLOW_LOCAL_URLS;
});

for (const address of [
  '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '127.9.9.9', '169.254.169.254',
  '172.16.0.1', '172.31.255.255', '192.168.1.1', '224.0.0.1', '255.255.255.255',
  '::', '::1', 'fc00::1', 'fd12::1', 'fe80::1', 'ff02::1',
  '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::',
]) {
  test(`blocks ${address}`, () => assert.equal(isBlockedAddress(address), true));
}

for (const address of [
  '8.8.8.8', '172.15.255.255', '172.32.0.1', '192.169.0.1', '2606:4700:4700::1111',
  '::ffff:8.8.8.8',
]) {
  test(`allows ${address}`, () => assert.equal(isBlockedAddress(address), false));
}

test('allows http and https URLs that resolve to public addresses', async () => {
  await assertSafeUrl('http://api.example.com/v1', fakeDns('8.8.8.8'));
  await assertSafeUrl('https://api.example.com:8443/v1', fakeDns('8.8.8.8', '2606:4700::1111'));
});

for (const [url, message] of [
  ['not a url', /not valid/],
  ['ftp://example.com', /http/],
  ['file:///etc/passwd', /http/],
  ['javascript:alert(1)', /http/],
  ['https://user:pass@example.com', /username or password/],
  ['https://user@example.com', /username or password/],
]) {
  test(`rejects ${url}`, async () => {
    await assert.rejects(assertSafeUrl(url, fakeDns('8.8.8.8')), { status: 400, message });
  });
}

// These use real address parsing: other spellings of 127.0.0.1 must not get through.
for (const url of [
  'http://127.0.0.1', 'http://127.1', 'http://2130706433', 'http://0x7f.0.0.1',
  'http://[::1]', 'http://[::ffff:127.0.0.1]', 'http://localhost',
]) {
  test(`rejects ${url}`, async () => {
    await assert.rejects(assertSafeUrl(url), { status: 400, message: /private or local/ });
  });
}

test('rejects a hostname if any of its addresses is private', async () => {
  await assert.rejects(assertSafeUrl('http://mixed.example', fakeDns('8.8.8.8', '10.0.0.1')), {
    message: /private or local/,
  });
});

test('rejects a hostname that does not resolve', async () => {
  const failingDns = async () => {
    throw new Error('ENOTFOUND');
  };
  await assert.rejects(assertSafeUrl('http://missing.example', failingDns), {
    status: 400,
    message: /could not be resolved/,
  });
});

test('ALLOW_LOCAL_URLS=true permits local addresses but keeps the other rules', async () => {
  process.env.ALLOW_LOCAL_URLS = 'true';

  await assertSafeUrl('http://127.0.0.1:4100/products');
  await assert.rejects(assertSafeUrl('ftp://127.0.0.1'), { message: /http/ });
  await assert.rejects(assertSafeUrl('http://user:pass@127.0.0.1'), { message: /username/ });
});
