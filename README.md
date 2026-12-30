# NexusBro Website and SEO Audit

A free audit of any public website, in your terminal or in your GitHub run summary. You get a score from 0 to 100, the top issues and a link to the full report on [nexusbro.com](https://nexusbro.com/?source=github_action&utm_source=github_action&utm_medium=repo_page&utm_campaign=website_audit). No key, no account, nothing to set up.

Want the whole site checked and not only 5 pages? Open [NexusBro.com](https://nexusbro.com/?source=github_action&utm_source=github_action&utm_medium=repo_page&utm_campaign=website_audit): an audit there starts at 10 pages and goes up to 250.

For a ready fix prompt on every finding, start the [14-day trial on NexusBro.com](https://nexusbro.com/membership?source=github_action&utm_source=github_action&utm_medium=repo_page&utm_campaign=website_audit&utm_content=trial_line): up to 250 pages in one audit, and you can cancel anytime before day 15.

## In your terminal

```bash
npx github:nexusbro-com/website-audit example.com
```

A real answer, from 26 December 2026:

```text
  Score 81 of 100   example.com   1 page read
  0 critical, 5 high, 4 medium, 3 low

  Fix first
  1. high  Missing meta description  (seo)
  2. high  No H1 tag found  (seo)
  3. high  Missing canonical URL  (seo)
  ...

  Full report with every issue and one fix prompt for your AI editor:
  https://nexusbro.com/?audit=...
```

It needs Node.js 18.3 or newer. One audit usually takes under a minute.

| Option | What it does |
| --- | --- |
| `--min-score 80` | Ends with code 1 when the score is lower than 80 |
| `--json` | Prints the result as JSON |
| `--version`, `--help` | Prints the version, or the help text |

End codes: `0` the audit is done, `1` below your lowest score or no score to compare, `2` no audit.

## In GitHub Actions

One setting, the web address:

```yaml
name: Website audit
on:
  workflow_dispatch:
  schedule:
    - cron: '17 6 * * 1'

permissions: {}

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: nexusbro-com/website-audit@v1
        with:
          url: https://example.com
```

This runs every Monday, and whenever you press "Run workflow". The score, the top issues and the report link are in the summary of the run.

| Input | Required | What it does |
| --- | --- | --- |
| `url` | yes | The public address of your website |
| `min-score` | no | The run fails when the score is lower than this number, or when your website gives no score. Leave it out and the run never fails. |

| Output | What it holds |
| --- | --- |
| `score` | The score from 0 to 100, empty when there is none |
| `report-url` | The link to the full report |
| `status` | `scored`, `not_scored`, `unreachable`, `refused`, `limit`, `busy` or `error` |

### Check each deployment

If your host reports deployments to GitHub, audit the new version as soon as it is online:

```yaml
name: Website audit
on: deployment_status

permissions: {}

jobs:
  audit:
    if: github.event.deployment_status.state == 'success'
    runs-on: ubuntu-latest
    steps:
      - uses: nexusbro-com/website-audit@v1
        with:
          url: ${{ github.event.deployment_status.environment_url }}
          min-score: 70
```

The address has to open without a login.

## What the audit checks

- **SEO:** titles, descriptions, sitemap, structured data, canonical links
- **Speed:** load time, page weight, scripts
- **Broken links:** pages that answer 404 or 500, images without a source
- **Accessibility:** image descriptions, labels, heading order, tap targets
- **Mobile:** viewport and zoom
- **Content:** placeholder text, thin and duplicate pages
- **Security:** keys left in the page code, security headers

It reads up to 5 pages. The full report lists every issue and gives you one fix prompt to paste into your AI editor.

## Good to know

- Free audits are limited per website per day. When the limit is reached you see a short note, and a GitHub run does not fail because of it.
- What is sent to nexusbro.com: the web address you give, and the name and version of this tool. Your code, your repository name and your secrets are not sent.
- Anyone who has the link can open the report. In a public repository everyone can read the run summary, so do not audit an address you want to keep private.
- Parts of the report, such as the fix prompt, are written with AI and can be wrong. Read a fix before you put it on your website, and open an issue here when something looks off.
- Audit only websites you own or may test.

## Questions

Open an issue here, or write to us at [nexusbro.com/contact](https://nexusbro.com/contact).

MIT License
