import { allDemoCases } from "@claim/fixtures";

const builtInDemoIds = new Set(allDemoCases.map((item) => `demo:${item.id}`));

export function isPublicDemoMode(): boolean {
  return process.env.PUBLIC_DEMO_MODE?.trim().toLowerCase() === "true";
}

export function shouldAllowFakeIpDns(): boolean {
  if (isPublicDemoMode()) return false;
  const blockFlag = process.env.BLOCK_FAKE_IP_DNS?.trim().toLowerCase();
  if (blockFlag === "true") return false;
  const allowFlag = process.env.ALLOW_FAKE_IP_DNS?.trim().toLowerCase();
  if (allowFlag === "true") return true;
  if (allowFlag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function isBuiltInDemoId(id: string): boolean {
  return builtInDemoIds.has(id);
}
