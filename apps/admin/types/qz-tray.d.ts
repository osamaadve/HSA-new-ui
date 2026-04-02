declare module 'qz-tray' {
  interface QZSecurity {
    setSignatureAlgorithm(algorithm: string): void
    setCertificatePromise(
      promise: (resolve: (cert: string | Promise<string>) => void, reject: (reason?: unknown) => void) => void
    ): void
    setSignaturePromise(
      promise: (toSign: string) => (resolve: (sig: string | Promise<string>) => void, reject: (reason?: unknown) => void) => void
    ): void
  }

  interface QZWebsocket {
    connect(options?: Record<string, unknown>): Promise<void>
    disconnect(): Promise<void>
    isActive(): boolean
  }

  interface QZPrinters {
    getDefault(): Promise<string>
    find(query?: string): Promise<string | string[]>
  }

  interface PrintDataItem {
    type: 'raw' | 'pixel'
    format: 'plain' | 'base64' | 'hex' | 'file' | 'image' | 'html' | 'pdf'
    data: string
    options?: Record<string, unknown>
  }

  interface QZConfig {
    reconfigure(options: Record<string, unknown>): void
  }

  interface QZConfigs {
    create(printer: string, options?: Record<string, unknown>): QZConfig
  }

  const security: QZSecurity
  const websocket: QZWebsocket
  const printers: QZPrinters
  const configs: QZConfigs

  function print(config: QZConfig, data: PrintDataItem[]): Promise<void>

  export default {
    security,
    websocket,
    printers,
    configs,
    print,
  }
}
