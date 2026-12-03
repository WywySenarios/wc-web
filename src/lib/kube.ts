import * as k8s from "@kubernetes/client-node";

import { CRONJOB, NAMESPACE } from "@/lib/config";

let kubeConfig: k8s.KubeConfig | null = null;
let batchApi: k8s.BatchV1Api | null = null;

function config(): k8s.KubeConfig {
  if (kubeConfig) return kubeConfig;
  const config = new k8s.KubeConfig();
  if (process.env.KUBERNETES_SERVICE_HOST) {
    config.loadFromCluster();
  } else {
    config.loadFromDefault();
  }
  kubeConfig = config;
  return config;
}

function batch(): k8s.BatchV1Api {
  if (!batchApi) batchApi = config().makeApiClient(k8s.BatchV1Api);
  return batchApi;
}

/**
 * Return a copy of the Job with `-session <id>` in the wc-harness container.
 * Replaces an existing pair so the injection is idempotent.
 */
export function withSessionArg(job: k8s.V1Job, sessionID: string): k8s.V1Job {
  const next = structuredClone(job);
  const container = next.spec?.template.spec?.containers.find(
    (item) => item.name === "wc-harness",
  );
  if (!container) {
    throw new Error("jobTemplate has no wc-harness container");
  }
  const args = [...(container.args ?? [])];
  const index = args.indexOf("-session");
  if (index >= 0) args.splice(index, 2);
  // Go's flag package stops at the first positional argument (the workspace),
  // so the flag must come before it.
  args.unshift("-session", sessionID);
  container.args = args;
  return next;
}

export async function createJobFromCronJob(
  jobName: string,
  sessionID: string,
): Promise<void> {
  const cron = await batch().readNamespacedCronJob({
    namespace: NAMESPACE,
    name: CRONJOB,
  });
  const template = cron.spec?.jobTemplate?.spec;
  if (!template) throw new Error(`cronjob ${CRONJOB} has no jobTemplate.spec`);

  const job: k8s.V1Job = {
    metadata: {
      name: jobName,
      namespace: NAMESPACE,
      labels: {
        "app.kubernetes.io/name": "wc-harness",
        "app.kubernetes.io/managed-by": "wc-web",
      },
    },
    spec: {
      ...template,
      ttlSecondsAfterFinished: template.ttlSecondsAfterFinished ?? 3600,
    },
  };
  await batch().createNamespacedJob({
    namespace: NAMESPACE,
    body: withSessionArg(job, sessionID),
  });
}
