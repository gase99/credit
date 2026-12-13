import { fetch } from 'sdk';
import { recordServiceHealth } from '../lib/trading-repository.js';

const SERVICES = [
  { name: 'binance_spot', url: 'https://data-api.binance.vision/api/v3/ping' },
  { name: 'binance_usdm_futures', url: 'https://fapi.binance.com/fapi/v1/ping' },
];

async function check(service) {
  const started = Date.now();
  try {
    const timeout = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
      ? AbortSignal.timeout(8_000)
      : undefined;
    const response = await fetch(service.url, {
      headers: { accept: 'application/json' },
      ...(timeout ? { signal: timeout } : {}),
    });
    const latencyMs = Date.now() - started;
    const status = response.ok ? (latencyMs > 3_000 ? 'degraded' : 'ok') : response.status === 429 ? 'degraded' : 'down';
    await recordServiceHealth({
      service: service.name,
      status,
      latencyMs,
      errorCode: response.ok ? null : String(response.status),
      details: response.ok ? '' : 'HTTP ' + response.status,
    });
    return { service: service.name, status, latencyMs };
  } catch (error) {
    const latencyMs = Date.now() - started;
    await recordServiceHealth({
      service: service.name,
      status: 'down',
      latencyMs,
      errorCode: error?.name || 'NETWORK_ERROR',
      details: error?.message || 'Network request failed',
    });
    return { service: service.name, status: 'down', latencyMs };
  }
}

export default async function () {
  const results = [];
  for (const service of SERVICES) results.push(await check(service));
  return { checked: results.length, results };
}
