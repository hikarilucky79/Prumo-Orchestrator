import { mcpConfig } from "./capabilities.js";
export { configure, unconfigure, type InstallResult } from "./install.js";
export {
  adapterBundle,
  compatibilityMatrix,
  detectEnvironment,
  getPromptTemplate,
  isSupportedNodeVersion,
  type AdapterBundle,
  type AdapterBundleFile,
  type BinaryStatus,
  type CapabilityEntry,
  type CapabilityKey,
  type CompatibilityRow,
  type EnvironmentInfo,
  type HostId,
  type PromptTemplate,
  type SupportLevel,
  type ToolVersionStatus,
} from "./capabilities.js";

export function adapter(host: string, entry: string, root: string) {
  return mcpConfig(host, entry, root);
}
