/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TENSORPASS_SITE_KEY?: string;
  readonly VITE_MCP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
