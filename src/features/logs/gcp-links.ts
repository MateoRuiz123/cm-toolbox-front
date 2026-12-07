import type { ModoCuentaGcp } from "@/shared/lib/ui-preferences";
import type { LogEnvironment } from "./api/logs-types";

export interface LogsGcpTarget {
  readonly workload: string;
  readonly namespace: string;
  readonly cluster: string;
  readonly env: LogEnvironment | string;
  readonly location?: string;
  readonly project?: string;
  readonly authUser?: string | null;
  readonly forceAccountChooser?: boolean;
}

const DEFAULT_PROJECT_BY_ENV: Record<string, string> = {
  prod: "cm-cluster-coordinadora-prod",
  test: "cm-cluster-coordinadora-test",
};

const DEFAULT_GKE_LOCATION = "us-central1";
const DEV_PLACEHOLDER_EMAIL = "dev.local@coordinadora.com";

/** Valida si un correo representa una cuenta humana usable para `authuser=` en GCP. */
export const isValidGcpUserAccount = (
  email: string | null | undefined,
): email is string => {
  const normalized = email?.trim().toLowerCase() ?? "";
  if (!normalized?.includes("@") || /\s/.test(normalized)) {
    return false;
  }
  if (
    normalized === DEV_PLACEHOLDER_EMAIL ||
    normalized.endsWith(".gserviceaccount.com")
  ) {
    return false;
  }
  return true;
};

/** Resuelve qué cuenta (o selector AccountChooser) aplicar según preferencia y sesión activa. */
export const resolveGcpAccountOption = (input: {
  readonly mode: ModoCuentaGcp;
  readonly customEmail?: string | null;
  readonly gcloudAccount?: string | null;
  readonly keycloakEmail?: string | null;
}): { readonly authUser?: string; readonly forceAccountChooser?: boolean } => {
  if (input.mode === "ask") {
    return { forceAccountChooser: true };
  }
  if (input.mode === "custom") {
    return isValidGcpUserAccount(input.customEmail)
      ? { authUser: input.customEmail.trim().toLowerCase() }
      : {};
  }
  if (isValidGcpUserAccount(input.gcloudAccount)) {
    return { authUser: input.gcloudAccount.trim().toLowerCase() };
  }
  if (isValidGcpUserAccount(input.keycloakEmail)) {
    return { authUser: input.keycloakEmail.trim().toLowerCase() };
  }
  return {};
};

const applyGcpAccountRouting = (
  baseUrl: string,
  target: Pick<LogsGcpTarget, "authUser" | "forceAccountChooser">,
): string => {
  if (target.forceAccountChooser) {
    return `https://accounts.google.com/AccountChooser?continue=${encodeURIComponent(baseUrl)}`;
  }
  if (isValidGcpUserAccount(target.authUser)) {
    const separator = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${separator}authuser=${encodeURIComponent(target.authUser.trim().toLowerCase())}`;
  }
  return baseUrl;
};

/** Resuelve el ID del proyecto de GCP a partir del target o del ambiente. */
export const resolveGcpProject = (target: LogsGcpTarget): string =>
  target.project?.trim() ||
  DEFAULT_PROJECT_BY_ENV[target.env] ||
  DEFAULT_PROJECT_BY_ENV.test;

/** Resuelve la ubicación GKE del clúster. */
export const resolveGcpLocation = (target: LogsGcpTarget): string =>
  target.location?.trim() || DEFAULT_GKE_LOCATION;

/** Construye la URL directa al Deployment en Google Kubernetes Engine Console. */
export const buildGkeWorkloadUrl = (target: LogsGcpTarget): string => {
  const project = resolveGcpProject(target);
  const location = resolveGcpLocation(target);
  const baseUrl = `https://console.cloud.google.com/kubernetes/deployment/${encodeURIComponent(location)}/${encodeURIComponent(target.cluster)}/${encodeURIComponent(target.namespace)}/${encodeURIComponent(target.workload)}/overview?project=${encodeURIComponent(project)}`;
  return applyGcpAccountRouting(baseUrl, target);
};

/** Construye la URL de Cloud Logging (Logs Explorer) filtrada por clúster, namespace y carga. */
export const buildGcpLogsExplorerUrl = (target: LogsGcpTarget): string => {
  const project = resolveGcpProject(target);
  const query = [
    'resource.type="k8s_container"',
    `resource.labels.cluster_name="${target.cluster}"`,
    `resource.labels.namespace_name="${target.namespace}"`,
    `resource.labels.pod_name:"${target.workload}"`,
  ].join("\n");
  const baseUrl = `https://console.cloud.google.com/logs/query;query=${encodeURIComponent(query)}?project=${encodeURIComponent(project)}`;
  return applyGcpAccountRouting(baseUrl, target);
};
