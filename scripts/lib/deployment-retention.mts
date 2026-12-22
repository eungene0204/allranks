type CommitMetadata = { allranksCommitSha?: string; githubCommitSha?: string };
export type Deployment = { uid: string; projectId: string; created: number; state: string; target?: string | null; meta?: CommitMetadata };
export type Production = { id: string; createdAt: number; readyState: string; meta?: CommitMetadata };

function version(meta: CommitMetadata | undefined, fallback: string) {
  return meta?.allranksCommitSha ?? meta?.githubCommitSha ?? fallback;
}

export function supersededDeployments(deployments: Deployment[], current: Production, project: string): Deployment[] {
  if (deployments.some(deployment => deployment.projectId !== project)) throw new Error('Unexpected project; stopped.');
  const older = deployments.filter(deployment => deployment.uid !== current.id && deployment.created < current.createdAt && ['READY', 'ERROR', 'CANCELED'].includes(deployment.state));
  const versions = new Set([version(current.meta, current.id)]);
  const rollbackIds = new Set<string>();
  const ready = older.filter(deployment => deployment.state === 'READY' && deployment.target === 'production').sort((a, b) => b.created - a.created);
  for (const deployment of ready) {
    const commit = version(deployment.meta, deployment.uid);
    if (versions.has(commit)) continue;
    versions.add(commit);
    rollbackIds.add(deployment.uid);
    if (rollbackIds.size === 2) break;
  }
  return older.filter(deployment => !rollbackIds.has(deployment.uid));
}
