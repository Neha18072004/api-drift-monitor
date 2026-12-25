import dns from 'node:dns/promises';
import { BlockList, isIPv6 } from 'node:net';
import { isLocalUrlAllowed } from '../config/env.js';
import { AppError } from '../middleware/AppError.js';

const BLOCKED_IPV4_RANGES = [
  ['0.0.0.0', 8], // "this network"; 0.0.0.0 reaches localhost on many systems
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, includes cloud metadata at 169.254.169.254
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // reserved
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // network testing
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved and broadcast
];

const BLOCKED_IPV6_RANGES = [
  ['::', 96], // unspecified (::), loopback (::1) and old IPv4-compatible addresses
  ['64:ff9b::', 96], // NAT64, can wrap a private IPv4 address
  ['2002::', 16], // 6to4, can wrap a private IPv4 address
  ['fc00::', 7], // private (unique local)
  ['fe80::', 10], // link-local
  ['fec0::', 10], // old site-local
  ['ff00::', 8], // multicast
];

const blockList = new BlockList();
BLOCKED_IPV4_RANGES.forEach(([address, prefix]) => blockList.addSubnet(address, prefix, 'ipv4'));
BLOCKED_IPV6_RANGES.forEach(([address, prefix]) => blockList.addSubnet(address, prefix, 'ipv6'));

// IPv4 addresses written as IPv6 (::ffff:127.0.0.1) are matched against the IPv4 ranges.
export function isBlockedAddress(address) {
  return blockList.check(address, isIPv6(address) ? 'ipv6' : 'ipv4');
}

// Throws an AppError unless the server may safely fetch this URL.
// `lookup` is a parameter so tests can fake DNS answers.
export async function assertSafeUrl(input, lookup = dns.lookup) {
  const url = parseHttpUrl(input);
  const addresses = await resolveHostname(url.hostname, lookup);

  if (!isLocalUrlAllowed() && addresses.some(isBlockedAddress)) {
    throw urlError('URL points to a private or local address');
  }
}

function parseHttpUrl(input) {
  if (!URL.canParse(input)) throw urlError('URL is not valid');

  const url = new URL(input);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw urlError('URL must start with http:// or https://');
  }
  if (url.username || url.password) {
    throw urlError('URL must not contain a username or password');
  }
  return url;
}

async function resolveHostname(hostname, lookup) {
  const host = hostname.replace(/^\[|\]$/g, ''); // IPv6 hostnames come as [::1]
  try {
    const results = await lookup(host, { all: true });
    return results.map((result) => result.address);
  } catch {
    throw urlError('URL hostname could not be resolved');
  }
}

function urlError(message) {
  return new AppError(400, message, { url: message });
}
