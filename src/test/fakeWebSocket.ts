/**
 * テスト用の WebSocket。本物の通信はしない。
 * 何もしなければ「つなごうとしている」ままなので、ふつうのテストでは WebSocket が無いのと同じに動く
 * (ベルは 30 秒ごとに読みにいく)。WebSocket の動きを試すテストだけが、server〜 でサーバー役をする。
 */
export class FakeWebSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  /** 作られた順 */
  static instances: FakeWebSocket[] = []

  readonly url: string
  readyState: number = FakeWebSocket.CONNECTING
  /** 画面が送ったメッセージ(JSON を読んだもの) */
  sent: unknown[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: ((event: { code: number }) => void) | null = null

  constructor(url: string | URL) {
    this.url = String(url)
    FakeWebSocket.instances.push(this)
  }

  static last(): FakeWebSocket {
    const ws = FakeWebSocket.instances.at(-1)
    if (!ws) throw new Error('WebSocket はまだ作られていません')
    return ws
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data) as unknown)
  }

  close(): void {
    this.serverClose(1000)
  }

  /** サーバー役: 接続を受け入れる */
  serverOpen(): void {
    this.readyState = FakeWebSocket.OPEN
    this.onopen?.()
  }

  /** サーバー役: メッセージを送る */
  serverSend(message: unknown): void {
    this.onmessage?.({ data: JSON.stringify(message) })
  }

  /** サーバー役: 切る */
  serverClose(code = 1006): void {
    if (this.readyState === FakeWebSocket.CLOSED) return
    this.readyState = FakeWebSocket.CLOSED
    this.onclose?.({ code })
  }
}
