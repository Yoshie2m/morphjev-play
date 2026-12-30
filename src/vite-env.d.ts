/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** データの置き場所（サイトの中の相対パス）。既定は開発用の見本の samples/。 */
  readonly VITE_DATA_ROOT?: string
}
