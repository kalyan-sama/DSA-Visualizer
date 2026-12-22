/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend base URL. Leave unset in development to use the Vite proxy. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
