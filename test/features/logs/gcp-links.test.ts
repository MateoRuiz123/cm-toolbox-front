import { describe, expect, it } from "vitest";
import {
  buildGcpLogsExplorerUrl,
  buildGkeWorkloadUrl,
  isValidGcpUserAccount,
  resolveGcpAccountOption,
} from "../../../src/features/logs/gcp-links";

const baseTarget = {
  workload: "cm-api-guias",
  namespace: "apis",
  cluster: "cluster-coordinadora-prod",
  env: "prod",
} as const;

describe("gcp-links", () => {
  it("valida cuentas humanas y descarta dev.local y cuentas de servicio", () => {
    expect(isValidGcpUserAccount("  Mateo@Coordinadora.com ")).toBe(true);
    expect(isValidGcpUserAccount("dev.local@coordinadora.com")).toBe(false);
    expect(
      isValidGcpUserAccount("sa-logs@proyecto.iam.gserviceaccount.com"),
    ).toBe(false);
    expect(isValidGcpUserAccount("sin-arroba")).toBe(false);
    expect(isValidGcpUserAccount("con espacios@coordinadora.com")).toBe(false);
  });

  it("prioriza modo ask, custom, gcloudAccount y fallback a keycloakEmail en resolveGcpAccountOption", () => {
    expect(
      resolveGcpAccountOption({
        mode: "ask",
        customEmail: "custom@coordinadora.com",
        gcloudAccount: "gcloud@coordinadora.com",
        keycloakEmail: "kc@coordinadora.com",
      }),
    ).toEqual({ forceAccountChooser: true });

    expect(
      resolveGcpAccountOption({
        mode: "custom",
        customEmail: "Custom@Coordinadora.com",
        gcloudAccount: "gcloud@coordinadora.com",
        keycloakEmail: "kc@coordinadora.com",
      }),
    ).toEqual({ authUser: "custom@coordinadora.com" });

    expect(
      resolveGcpAccountOption({
        mode: "auto",
        gcloudAccount: "gcloud@coordinadora.com",
        keycloakEmail: "kc@coordinadora.com",
      }),
    ).toEqual({ authUser: "gcloud@coordinadora.com" });

    expect(
      resolveGcpAccountOption({
        mode: "auto",
        gcloudAccount: "sa@proyecto.iam.gserviceaccount.com",
        keycloakEmail: "kc@coordinadora.com",
      }),
    ).toEqual({ authUser: "kc@coordinadora.com" });

    expect(
      resolveGcpAccountOption({
        mode: "auto",
        gcloudAccount: null,
        keycloakEmail: "dev.local@coordinadora.com",
      }),
    ).toEqual({});
  });

  it("genera URLs base, con authuser y con AccountChooser según target", () => {
    expect(buildGkeWorkloadUrl(baseTarget)).toBe(
      "https://console.cloud.google.com/kubernetes/deployment/us-central1/cluster-coordinadora-prod/apis/cm-api-guias/overview?project=cm-cluster-coordinadora-prod",
    );

    const gkeWithUser = buildGkeWorkloadUrl({
      ...baseTarget,
      authUser: "Mateo@Coordinadora.com",
    });
    expect(gkeWithUser).toContain("&authuser=mateo%40coordinadora.com");

    const logsWithUser = buildGcpLogsExplorerUrl({
      ...baseTarget,
      authUser: "mateo@coordinadora.com",
    });
    expect(logsWithUser).toContain(
      "https://console.cloud.google.com/logs/query;query=",
    );
    expect(logsWithUser).toContain("&authuser=mateo%40coordinadora.com");

    const chooserUrl = buildGkeWorkloadUrl({
      ...baseTarget,
      forceAccountChooser: true,
    });
    expect(chooserUrl).toMatch(
      /^https:\/\/accounts\.google\.com\/AccountChooser\?continue=https%3A%2F%2Fconsole\.cloud\.google\.com/,
    );
  });
});
