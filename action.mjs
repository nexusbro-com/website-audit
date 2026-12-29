// The GitHub Action: one free NexusBro audit, written into the run summary.
// The run fails only when "min-score" is set and the website scores lower, or gives no score to compare.
import { appendFileSync } from 'node:fs';
import { audit, browserLink, clean, readAddress, readMinScore, reportLink, whyNoScore } from './audit.mjs';

const PLACE = { source: 'github_action', medium: 'run_summary' };
const MARK = { critical: '🔴', high: '🟠', medium: '🟡', low: '⚪' };

// Text from the audited website is shown as plain text: no markdown, no HTML, no links, no workflow commands.
const plain = (text) => clean(text).replace(/[\\`*_{}[\]<>()#!|~&@:]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/www\./gi, 'www&#46;');
const log = (text) => console.log(clean(text, 600).replace(/##\[/g, '## ['));
const annotate = (level, text) => console.log(`::${level} title=NexusBro website audit::${clean(text, 600).replace(/%/g, '%25')}`);
const write = (file, lines) => process.env[file] && appendFileSync(process.env[file], `${lines.join('\n')}\n`);
const input = (name) => process.env[`INPUT_${name.toUpperCase()}`] ?? '';

const target = readAddress(input('url'));
const { min, error } = readMinScore(input('min-score'));
const gated = min !== null || Boolean(error);

// The owner asked for a lowest score: the run fails. No lowest score: a warning, and the run goes on.
function stop(text) {
  annotate(gated ? 'error' : 'warning', text);
  if (gated) process.exitCode = 1;
}

async function main() {
  if (target.error || error) return stop(target.error || error);
  const { host } = target;
  log(`Reading ${host}. This usually takes under a minute.`);
  const result = await audit(target.url, { client: 'github-action', onWait: (ms) => log(`NexusBro is busy or out of reach. Trying once more in ${Math.round(ms / 1000)} seconds.`) });
  const report = reportLink(result.report, PLACE);
  write('GITHUB_OUTPUT', [`status=${result.status}`, `score=${result.score ?? ''}`, `report-url=${report ?? ''}`]);

  if (result.status !== 'scored') {
    const why = whyNoScore(result, host);
    write('GITHUB_STEP_SUMMARY', ['## NexusBro website audit', '', plain(why), '', `[Check ${plain(host)} in your browser](${browserLink(target.url, PLACE)})`]);
    // A busy day on our side or a network fault never fails your run.
    if (['unreachable', 'not_scored', 'refused'].includes(result.status)) stop(why);
    else annotate('warning', why);
    return;
  }

  const { score, pages, counts, issues } = result;
  const total = `${pages} ${pages === 1 ? 'page' : 'pages'} read: ${counts.critical} critical, ${counts.high} high, ${counts.medium} medium, ${counts.low} low.`;
  log(`${host} scores ${score} of 100. ${total}`);
  issues.forEach((issue, i) => log(`${i + 1}. ${issue.severity}: ${issue.message}`));
  if (report) log(`Full report: ${report}`);
  write('GITHUB_STEP_SUMMARY', [
    `## ${plain(host)} scores ${score} of 100`,
    '',
    total,
    ...(issues.length ? ['', '| Severity | Fix first | Area |', '| --- | --- | --- |', ...issues.map((i) => `| ${MARK[i.severity]} ${i.severity} | ${plain(i.message)} | ${plain(i.area)} |`)] : []),
    ...(report ? ['', `**[Open the full report](${report})** for every issue and one fix prompt for your AI editor.`] : []),
  ]);
  if (min !== null && score < min) stop(`${host} scores ${score}, below your lowest score of ${min}.`);
}

await main();
