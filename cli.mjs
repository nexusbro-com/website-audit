#!/usr/bin/env node
// npx github:nexusbro-com/website-audit example.com : a free website audit in your terminal.
import { parseArgs } from 'node:util';
import { SITE, VERSION, audit, browserLink, readAddress, readMinScore, reportLink, whyNoScore } from './audit.mjs';

const PLACE = { source: 'npx', medium: 'terminal' };
const HELP = `NexusBro: a free website and SEO audit in your terminal

  npx github:nexusbro-com/website-audit example.com

You get a score from 0 to 100, the top issues and a link to the full report.
Free, no key and no account. One audit usually takes under a minute.

Options
  --min-score <0 to 100>   end with code 1 when the score is lower
  --json                   print the result as JSON
  --version                print the version
  --help                   print this text

End codes
  0  the audit is done    1  below your lowest score, or no score to compare    2  no audit

${SITE}`;

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, text) => (color ? `\u001b[${code}m${text}\u001b[0m` : text);
const TONE = { critical: '1;31', high: '31', medium: '33', low: '36' };
const say = (line = '') => process.stdout.write(`${line}\n`);
const note = (line) => process.stderr.write(`${line}\n`);

function stop(message, code) {
  note(message);
  process.exitCode = code;
}

// Shows how long the audit is running, on a screen only. Returns the function that clears the line.
function working(host) {
  if (!process.stderr.isTTY) {
    note(`Reading ${host}. This usually takes under a minute.`);
    return () => {};
  }
  const start = Date.now();
  const show = () => process.stderr.write(`\rReading ${host}. This usually takes under a minute: ${Math.round((Date.now() - start) / 1000)} s `);
  show();
  const timer = setInterval(show, 1000);
  return () => {
    clearInterval(timer);
    process.stderr.write('\r\u001b[K');
  };
}

async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: { 'min-score': { type: 'string' }, json: { type: 'boolean' }, version: { type: 'boolean', short: 'v' }, help: { type: 'boolean', short: 'h' } },
    });
  } catch (err) {
    return stop(`${err.message}\n\n${HELP}`, 2);
  }
  const { values, positionals } = args;
  if (values.help) return say(HELP);
  if (values.version) return say(VERSION);
  if (positionals.length !== 1) return stop(HELP, 2);

  const target = readAddress(positionals[0]);
  if (target.error) return stop(target.error, 2);
  const { min, error } = readMinScore(values['min-score']);
  if (error) return stop(error, 2);

  const done = working(target.host);
  const result = await audit(target.url, { client: 'cli', onWait: (ms) => note(`\nNexusBro is busy or out of reach. Trying once more in ${Math.round(ms / 1000)} seconds.`) });
  done();
  const report = reportLink(result.report, PLACE);
  const scored = result.status === 'scored';
  const below = min !== null && (!scored || result.score < min);

  if (values.json) {
    say(JSON.stringify({ site: target.host, status: result.status, score: result.score ?? null, pages: result.pages ?? 0, counts: result.counts ?? null, issues: result.issues ?? [], report }, null, 2));
  } else if (scored) {
    const { counts } = result;
    say();
    say(`  ${paint('1', `Score ${result.score} of 100`)}   ${target.host}   ${result.pages} ${result.pages === 1 ? 'page' : 'pages'} read`);
    say(`  ${counts.critical} critical, ${counts.high} high, ${counts.medium} medium, ${counts.low} low`);
    if (result.issues.length) {
      say();
      say('  Fix first');
      result.issues.forEach((issue, i) => say(`  ${i + 1}. ${paint(TONE[issue.severity], issue.severity)}  ${issue.message}${issue.area ? `  (${issue.area})` : ''}`));
    }
    if (report) {
      say();
      say('  Full report with every issue and one fix prompt for your AI editor:');
      say(`  ${paint('4', report)}`);
    }
    say();
  }
  if (!scored) {
    note(whyNoScore(result, target.host));
    if (!values.json) note(`Check it in your browser: ${browserLink(target.url, PLACE)}`);
    process.exitCode = min !== null && ['unreachable', 'not_scored'].includes(result.status) ? 1 : 2;
  } else if (below) {
    stop(`Score ${result.score} is below your lowest score of ${min}.`, 1);
  }
}

await main();
