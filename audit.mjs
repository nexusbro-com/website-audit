// The NexusBro audit client, shared by the command (cli.mjs) and the GitHub Action (action.mjs).
// It asks nexusbro.com for one free audit of a public website and reads the answer.
// It sends the web address you give it and this client's name and version. Nothing else, and no key.

export const VERSION = '1.0.0';
export const SITE = 'https://nexusbro.com';
const ENDPOINT = `${SITE}/api/agents/mcp`;
const TIMEOUT_MS = 240_000;
const SEVERITIES = ['critical', 'high', 'medium', 'low'];

/** One line of plain text: no control characters, no text direction tricks, so a page title can never steer a terminal. */
export function clean(value, max = 300) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const PRIVATE_HOST = /^(localhost|.*\.(localhost|local|internal|test|invalid)|0\.0\.0\.0|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|169\.254(\.\d+){2}|\[.*\])$/i;

/** The address as it will be sent, or a sentence that says what to change. */
export function readAddress(input) {
  const raw = clean(input, 400);
  if (!raw) return { error: 'Give the public address of a website, for example example.com' };
  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { error: `"${raw}" is not a web address. Use one like example.com or https://example.com/pricing` };
  }
  if (!/^https?:$/.test(url.protocol)) return { error: 'The address has to start with http:// or https://' };
  if (url.username || url.password) return { error: 'Take the user name and password out of the address. A report opens for anyone who has its link.' };
  if (PRIVATE_HOST.test(url.hostname) || !url.hostname.includes('.')) return { error: `NexusBro reads public websites only, and ${url.hostname} is not public. Use the address your visitors open.` };
  url.hash = '';
  if (url.href.length > 300) return { error: 'The address is longer than 300 characters. Use a shorter one, for example the home page.' };
  return { url: url.href, host: url.hostname };
}

/** The lowest score as a number, null when none is set, or an error sentence. */
export function readMinScore(input) {
  const raw = clean(input, 20);
  if (!raw) return { min: null };
  const min = Number(raw);
  return Number.isFinite(min) && min >= 0 && min <= 100 ? { min } : { min: null, error: `The lowest score has to be a number from 0 to 100, and "${raw}" is not.` };
}

/** Our own link with the place it was opened from, or null for any other address. */
export function reportLink(value, place) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.origin !== SITE || !/^[\w-]{4,64}$/.test(url.searchParams.get('audit') ?? '')) return null;
  return tagged(`/?audit=${url.searchParams.get('audit')}`, place);
}

/** The page that checks this website in a browser, for the times when no audit came back here. */
export function browserLink(address, place) {
  return tagged(`/?url=${encodeURIComponent(address)}&scan=1&source=${place.source}`, place, '#nb-audit-tool');
}

function tagged(path, place, hash = '') {
  return `${SITE}${path}&utm_source=${place.source}&utm_medium=${place.medium}&utm_campaign=website_audit${hash}`;
}

/** Reads the answer text into parts. Every part is checked, so nothing unexpected is passed on. */
export function readAnswer(text, isError) {
  const lines = String(text ?? '').slice(0, 200_000).split('\n');
  const all = lines.join(' ');
  if (isError) {
    if (/Too many audits at once/i.test(all)) return { status: 'wait' };
    if (/used its free audits for today/i.test(all)) return { status: 'limit' };
    if (/busy for today/i.test(all)) return { status: 'busy' };
    if (/cannot be audited from the public tool/i.test(all)) return { status: 'refused', reason: 'This website cannot be audited here.' };
    if (/not the address of a public website|^Invalid or blocked URL/i.test(all)) return { status: 'refused', reason: 'NexusBro could not use this address. It has to be a website that anyone can open.' };
    return { status: 'error', reason: 'The audit did not finish. Try again in a few minutes.' };
  }
  // The fix prompt holds text of the audited page, so the answer's own lines are read around it, never inside it.
  const start = lines.indexOf('[fix prompt starts]');
  const end = lines.lastIndexOf('[fix prompt ends]');
  const own = start >= 0 && end > start ? [...lines.slice(0, start), ...lines.slice(end + 1)] : lines;
  const head = own.find((l) => /^Score: /.test(l));
  if (!head) return { status: 'unreachable', reason: clean(own[1] || 'The website could not be read.', 300) };
  const num = (re) => Number((re.exec(head) ?? [])[1] ?? 0);
  const score = /^Score: (\d{1,3})\/100\b/.exec(head);
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, num(new RegExp(`(\\d+) ${s}\\b`))]));
  const issues = own
    .map((l) => /^\d{1,2}\. \[(critical|high|medium|low)\] (.+?)(?: \(([a-z0-9 _-]{2,40})\))?$/i.exec(l))
    .filter(Boolean)
    .map((m) => ({ severity: m[1].toLowerCase(), message: clean(m[2], 220), area: m[3] ? clean(m[3], 40) : '' }));
  const report = own.map((l) => /^Full report: (\S+)$/.exec(l)).filter(Boolean).pop();
  const value = score ? Number(score[1]) : null;
  return { status: value === null || value > 100 ? 'not_scored' : 'scored', score: value !== null && value <= 100 ? value : null, pages: num(/pages scanned: (\d+)/), counts, issues, report: report ? report[1] : null };
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function ask(address, client) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'user-agent': `nexusbro-${client}/${VERSION} (+${SITE})`,
      'x-nexusbro-client': `${client}/${VERSION}`,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'audit_website', arguments: { url: address } } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  let answer = null;
  try {
    answer = await res.json();
  } catch {
    // not JSON: handled below
  }
  const parts = answer?.result?.content;
  if (!Array.isArray(parts)) return { status: 'error', again: true, reason: `nexusbro.com did not answer as expected (HTTP ${res.status}).` };
  return readAnswer(parts.filter((p) => p?.type === 'text').map((p) => p.text).join('\n'), answer.result.isError === true);
}

/** Runs one audit. A short outage or a busy minute gets one more try. It never throws. */
export async function audit(address, { client, onWait = () => {} }) {
  for (let attempt = 1; ; attempt += 1) {
    let result;
    try {
      result = await ask(address, client);
    } catch (err) {
      const late = err?.name === 'TimeoutError';
      result = { status: 'error', again: !late, reason: late ? 'The audit took longer than 4 minutes.' : 'nexusbro.com could not be reached from here.' };
    }
    const wait = result.status === 'wait';
    if (attempt === 1 && (wait || result.again)) {
      const ms = wait ? 61_000 + Math.floor(Math.random() * 30_000) : 5_000;
      onWait(ms);
      await pause(ms);
      continue;
    }
    if (wait) return { status: 'busy' };
    delete result.again;
    return result;
  }
}

/** What to tell a person when there is no score. */
export function whyNoScore(result, host) {
  switch (result.status) {
    case 'limit':
      return `The free audits for ${host} are used up for today. Try again tomorrow.`;
    case 'busy':
      return 'NexusBro is busy right now. Try again later.';
    case 'not_scored':
      return `NexusBro opened ${host} but could not give it a score.`;
    default:
      return result.reason || 'The audit did not finish.';
  }
}
