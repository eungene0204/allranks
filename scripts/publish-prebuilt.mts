import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { verifyLiveDeployment, type LiveDeployment, type ProductionAlias } from './lib/live-deployment.mts';

const project = 'prj_2RfHpDzlnGca2WYligjkLBKahArz';
const team = 'team_dRyhQQJOFiIWaVTkcPYzZGK3';
const productionUrl = 'https://allranks.world';
const marker = '[allranks-prebuilt]';
function capture(command: string, args: string[]) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}
function run(command: string, args: string[], env = process.env) {
  execFileSync(command, args, { stdio: 'inherit', env });
}
function production() {
  const alias = JSON.parse(capture('vercel', ['api', `/v4/aliases/allranks.world?teamId=${team}`])) as ProductionAlias;
  const deployment = JSON.parse(capture('vercel', ['api', `/v13/deployments/${alias.deploymentId}?teamId=${team}`])) as LiveDeployment;
  return verifyLiveDeployment(alias, deployment, project);
}
function currentSha() {
  const meta = production().meta;
  return meta?.allranksCommitSha ?? meta?.githubCommitSha;
}
// Operational tooling and progress records are absent from the application's runtime.
// A follow-up fix to the publisher alone can be pushed without repackaging an identical site.
function equivalentLiveCommit(live: string | undefined, sha: string) {
  if (!live) return false;
  if (live === sha) return true;
  const operationalFiles = new Set(['scripts/publish-prebuilt.mts', 'scripts/prune-deployments.mts', 'scripts/lib/deployment-retention.mts', 'scripts/lib/live-deployment.mts', 'scripts/deployment-cost.test.mts', 'docs/gotchas-history.md', 'project_plan.md']);
  try {
    capture('git', ['merge-base', '--is-ancestor', live, sha]);
    const changed = capture('git', ['diff', '--name-only', live, sha]).split('\n').filter(Boolean);
    return changed.length > 0 && changed.every(file => operationalFiles.has(file));
  } catch {
    return false;
  }
}
function readyPrebuilt(sha: string): string | undefined {
  // The CLI emits either a bare URL or a JSON document in non-interactive mode.
  // Look up the deployment by its explicit commit metadata instead, including when retrying.
  const list = JSON.parse(capture('vercel', ['api', `/v6/deployments?projectId=${project}&teamId=${team}&limit=20&meta-allranksCommitSha=${sha}`]));
  const candidates = list.deployments as { uid: string; projectId: string; target: string; state: string; meta?: { allranksCommitSha?: string } }[];
  for (const candidate of candidates) {
    if (candidate.projectId !== project || candidate.target !== 'production' || candidate.state !== 'READY' || candidate.meta?.allranksCommitSha !== sha) continue;
    const deployment = JSON.parse(capture('vercel', ['api', `/v13/deployments/${candidate.uid}?teamId=${team}`]));
    if (deployment.prebuilt === true && deployment.readyState === 'READY' && /^[a-z0-9.-]+\.vercel\.app$/.test(deployment.url)) return `https://${deployment.url}`;
  }
}
function checkRemote(sha: string) {
  run('git', ['fetch', 'origin', 'main']);
  run('git', ['merge-base', '--is-ancestor', 'origin/main', sha]);
}
function checkSite(url: string, staged: boolean) {
  for (const [path, content] of [['/', 'text/html'], ['/robots.txt', 'text/plain'], ['/ranking/population', 'text/html'], ['/country/KR', 'text/html'], ['/sitemap.xml', 'xml'], ['/ranking/eu-renewable-energy-share-2025/poster?story=snapshot', 'image/png']]) {
    const options = ['--fail', '--silent', '--show-error', '--output', '/dev/null', '--write-out', '%{http_code} %{content_type}', '--max-time', '60'];
    const result = staged
      ? capture('vercel', ['curl', path, '--deployment', url, '--', ...options])
      : capture('curl', [...options, `${url}${path}`]);
    if (!result.startsWith('200 ') || !result.includes(content)) throw new Error(`Unexpected ${path} response: ${result}`);
    console.log(`${path} ${result}`);
  }
}

const buildStamp = '.vercel/allranks-build-tree';
function assertIndexedFiles() {
  run('git', ['diff', '--quiet']);
  if (capture('git', ['ls-files', '--others', '--exclude-standard'])) throw new Error('Review and stage untracked files before building');
}
function buildIdentity(tree: string) {
  return JSON.stringify({ tree, buildId: readFileSync('.next/BUILD_ID', 'utf8').trim() });
}
function prepareBuild() {
  assertIndexedFiles();
  const tree = capture('git', ['write-tree']);
  rmSync(buildStamp, { force: true });
  run('git', ['diff', '--cached', '--check']);
  run('vercel', ['pull', '--project', project, '--environment', 'production', '--yes']);
  run('vercel', ['build', '--project', project, '--prod', '--yes']);
  if (!existsSync('.vercel/output/config.json') || !existsSync('.next/BUILD_ID')) throw new Error('Build output is incomplete');
  run('npm', ['run', 'seo:ci'], { ...process.env, SKIP_BUILD: '1' });
  assertIndexedFiles();
  if (capture('git', ['write-tree']) !== tree) throw new Error('Staged files changed during build; review and rebuild');
  writeFileSync(buildStamp, buildIdentity(tree));
}
function preparedFor(tree: string) {
  return existsSync(buildStamp) && existsSync('.vercel/output/config.json') && existsSync('.next/BUILD_ID') && readFileSync(buildStamp, 'utf8') === buildIdentity(tree);
}

const sha = capture('git', ['rev-parse', 'HEAD']);
if (process.argv.includes('--prepare')) {
  checkRemote(sha);
  prepareBuild();
  console.log('Verified build for the staged tree; commit it before publishing.');
  process.exit(0);
}
if (capture('git', ['status', '--porcelain'])) throw new Error('Publish requires a clean, committed checkout');
checkRemote(sha);
if (equivalentLiveCommit(currentSha(), sha)) {
  checkSite(productionUrl, false);
  run('git', ['push', 'origin', `${sha}:refs/heads/main`]);
  console.log('The application for this commit is already live. No new deployment.');
} else {
  const message = capture('git', ['log', '-1', '--format=%B']);
  if (!message.includes(marker)) throw new Error(`Use ${marker} in the publish commit message to skip the duplicate Git build.`);
  const tree = capture('git', ['rev-parse', 'HEAD^{tree}']);
  if (!preparedFor(tree)) prepareBuild();
  if (!preparedFor(tree) || capture('git', ['status', '--porcelain'])) throw new Error('Prepared build does not match the committed tree');
  let url = readyPrebuilt(sha);
  if (!url) {
    capture('vercel', ['deploy', '--project', project, '--prebuilt', '--prod', '--skip-domain', '--yes', '--meta', `allranksCommitSha=${sha}`]);
    url = readyPrebuilt(sha);
  }
  if (!url) throw new Error('Expected READY prebuilt deployment for this commit');
  checkSite(url, true);
  // Keep the working production live until a healthy replacement exists.
  checkRemote(sha);
  run('git', ['push', 'origin', `${sha}:refs/heads/main`]);
  run('git', ['fetch', 'origin', 'main']);
  if (capture('git', ['rev-parse', 'origin/main']) !== sha) throw new Error('main moved while deploying; do not promote stale build');
  run('vercel', ['promote', url, '--yes']);
  const current = production();
  if (current.url !== new URL(url).host || currentSha() !== sha) throw new Error('Production does not point to expected deployment');
  checkSite(productionUrl, false);
  console.log(`Published ${sha} (${current.id})`);
}
run('npm', ['run', 'deployments:prune', '--', '--apply']);
