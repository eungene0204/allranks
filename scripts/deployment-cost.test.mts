import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

function ignored(env: string, message: string) {
  const result = spawnSync(process.execPath, ['scripts/vercel-ignore-build.mjs'], {
    env: { ...process.env, VERCEL_ENV: env, VERCEL_GIT_COMMIT_MESSAGE: message },
  });
  assert.ok(result.status === 0 || result.status === 1, String(result.stderr));
  return result.status === 0;
}

test('normal Git production pushes still build', () => assert.equal(ignored('production', 'Fix page'), false));
test('local prebuilt publishing skips the duplicate Git build', () => assert.equal(ignored('production', 'Publish edition [allranks-prebuilt]'), true));
test('automatic preview builds are skipped', () => assert.equal(ignored('preview', 'Work in progress'), true));
test('Vercel uses the build decision script', () => {
  const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
  assert.equal(config.ignoreCommand, 'node scripts/vercel-ignore-build.mjs');
});

import { supersededDeployments } from './lib/deployment-retention.mts';

test('retention preserves current production and two previous ready production rollbacks', () => {
  const current = { id: 'current', createdAt: 100, readyState: 'READY' };
  const deployments = [
    { uid: 'older', projectId: 'project', created: 60, state: 'READY', target: 'production' },
    { uid: 'previous', projectId: 'project', created: 90, state: 'READY', target: 'production' },
    { uid: 'current', projectId: 'project', created: 100, state: 'READY', target: 'production' },
    { uid: 'preview', projectId: 'project', created: 95, state: 'READY', target: null },
    { uid: 'rollback', projectId: 'project', created: 80, state: 'READY', target: 'production' },
    { uid: 'building', projectId: 'project', created: 50, state: 'BUILDING', target: 'production' },
    { uid: 'new', projectId: 'project', created: 110, state: 'READY', target: 'production' },
  ];
  assert.deepEqual(supersededDeployments(deployments, current, 'project').map(d => d.uid).sort(), ['older', 'preview']);
});

import { columnDay, columnFiles, publishedColumns, readColumn } from '../src/lib/columns.ts';

test('production editorial snapshot keeps published, verified editions only', () => {
  const env = process.env as Record<string, string | undefined>;
  const prior = env.NODE_ENV;
  env.NODE_ENV = 'production';
  try {
    const expected = columnFiles().map(readColumn).filter(column => column.verified && column.publishedOn <= columnDay());
    assert.deepEqual(publishedColumns(), expected);
    assert.deepEqual(publishedColumns(), expected);
  } finally {
    if (prior === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = prior;
  }
});

import robots from '../src/app/robots.ts';

test('crawler rules preserve search HTML and disallow only costly measured traffic', () => {
  const { rules } = robots();
  const groups = Array.isArray(rules) ? rules : [rules];
  const rule = (agent: string) => groups.find(group => [group.userAgent].flat().includes(agent));
  assert.equal(rule('*')?.allow, '/');
  assert.equal(rule('PerplexityBot')?.allow, '/');
  assert.equal(rule('PerplexityBot')?.disallow, '/ranking/*/poster');
  assert.equal(rule('OAI-SearchBot')?.disallow, '/ranking/*/poster');
  assert.equal(rule('SERankingBacklinksBot')?.disallow, '/country/');
  assert.deepEqual(rule('meta-webindexer')?.disallow, ['/ranking/*/poster', '/ranking/*/card']);
  assert.deepEqual(rule('meta-externalagent')?.disallow, ['/ranking/*/poster', '/ranking/*/card']);
  assert.equal(rule('facebookexternalhit'), undefined);
  assert.equal(rule('Googlebot'), undefined);
});

test('duplicate production commits do not consume rollback slots', () => {
  const current = { id: 'current', createdAt: 100, readyState: 'READY', meta: { githubCommitSha: 'same' } };
  const deployments = [
    { uid: 'duplicate', projectId: 'project', created: 99, state: 'READY', target: 'production', meta: { githubCommitSha: 'same' } },
    { uid: 'previous', projectId: 'project', created: 90, state: 'READY', target: 'production', meta: { githubCommitSha: 'previous' } },
    { uid: 'older', projectId: 'project', created: 80, state: 'READY', target: 'production', meta: { githubCommitSha: 'older' } },
  ];
  assert.deepEqual(supersededDeployments(deployments, current, 'project').map(d => d.uid), ['duplicate']);
});

import { verifyLiveDeployment } from './lib/live-deployment.mts';

test('cleanup trusts the ready deployment serving the production domain and rejects a different project', () => {
  const alias = { alias: 'allranks.world', projectId: 'project', deploymentId: 'ready' };
  const deployment = { id: 'ready', projectId: 'project', target: 'production', readyState: 'READY', createdAt: 123, url: 'allranks.vercel.app' };
  assert.equal(verifyLiveDeployment(alias, deployment, 'project').id, 'ready');
  assert.throws(() => verifyLiveDeployment(alias, { ...deployment, id: 'canceled', readyState: 'CANCELED' }, 'project'));
  assert.throws(() => verifyLiveDeployment(alias, { ...deployment, projectId: 'other' }, 'project'));
});
