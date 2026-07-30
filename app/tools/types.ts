import type { ComponentType } from "react";

export type ToolId =
  | "json"
  | "json-hero"
  | "base64"
  | "url"
  | "timestamp"
  | "hash"
  | "regex"
  | "uuid"
  | "color"
  | "jwt"
  | "case"
  | "radix"
  | "text"
  | "diff"
  | "qr"
  | "yaml"
  | "sql"
  | "markdown"
  | "cron"
  | "password"
  | "xml"
  | "toml"
  | "json-xml"
  | "json-types"
  | "csv"
  | "text-clean"
  | "android-shape"
  | "android-selector"
  | "android-density"
  | "android-resources";

export type ToolTint = "orange" | "olive" | "lavender";

export type Tool = {
  id: ToolId;
  name: string;
  description: string;
  icon: string;
  tint: ToolTint;
  keywords: string;
};

export type ToolOptionGroup = {
  label: string;
  values: [string, string][];
  partIndex?: number;
};

export type ToolOptionsDefinition =
  | { kind: "text"; label: string }
  | { kind: "buttons"; groups: ToolOptionGroup[]; separator?: string };

export type ToolProcessContext = {
  input: string;
  option: string;
  secondaryInput: string;
  state: Record<string, string | number | boolean>;
};

export type ToolWorkbenchProps = {
  tab: ToolTab;
  copied: boolean;
  update: (patch: Partial<ToolTab>) => void;
  run: () => void;
  copy: () => void;
  panelHeight: number;
};

export type ToolDefinition = Tool & {
  example: string;
  secondaryExample?: string;
  defaultOption: string;
  actionLabel?: string;
  outputKind?: "text" | "markdown-preview";
  options?: ToolOptionsDefinition;
  workbench?: ComponentType<ToolWorkbenchProps>;
  process: (context: ToolProcessContext) => string | Promise<string>;
};

export type ToolTab = {
  key: string;
  toolId: ToolId;
  instance: number;
  input: string;
  secondaryInput: string;
  output: string;
  option: string;
  jsonPanelHeight: number;
  panelSplitPercent: number;
  inputCollapsed: boolean;
  jsonInputScrollTop: number;
  jsonInputScrollLeft: number;
  jsonOutputScrollTop: number;
  jsonOutputScrollLeft: number;
  jsonSearchQuery: string;
  jsonSearchResultIndex: number;
  jsonResultSplitPercent: number;
  jsonAutoFormatTime: boolean;
  jsonFormatNumbers: boolean;
  jsonAutoLocate: boolean;
  jsonRegexSearch: boolean;
  jsonCompareInput: string;
  toolState: Record<string, string | number | boolean>;
};
