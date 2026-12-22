import type { Production } from './deployment-retention.mts';

export type ProductionAlias = { alias: string; projectId: string; deploymentId: string };
export type LiveDeployment = Production & { url: string; projectId: string; target: string };

export function verifyLiveDeployment(alias: ProductionAlias, deployment: LiveDeployment, project: string) {
  if (alias.alias !== 'allranks.world' || alias.projectId !== project || deployment.projectId !== project || alias.deploymentId !== deployment.id || deployment.target !== 'production' || deployment.readyState !== 'READY' || !Number.isFinite(deployment.createdAt)) {
    throw new Error('No healthy deployment for the AllRanks production domain; stopped.');
  }
  return deployment;
}
