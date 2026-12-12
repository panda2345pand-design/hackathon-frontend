// ブラウザの音声入力(Web Speech API)。使えるかどうかと、1 回分の聞き取り。
// 話した声は、ブラウザの音声認識で文字にする(Chrome では声が Google の音声認識に送られる。端末の中だけでは終わらない)。
// Nego のサーバーには声を送らず、保存もしない。受け取るのは文字になった答えだけ。

interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>
}

export interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((event: SpeechResultEvent) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechCtor = new () => SpeechRecognitionLike

function speechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function speechSupported(): boolean {
  return speechCtor() !== null
}

/** 日本語で聞き取る。話し終わると onText に文字を渡す。null を返したら使えない */
export function createJaRecognition(): SpeechRecognitionLike | null {
  const Ctor = speechCtor()
  if (!Ctor) return null
  const rec = new Ctor()
  rec.lang = 'ja-JP'
  rec.interimResults = false
  rec.continuous = false
  rec.maxAlternatives = 1
  return rec
}

/** 聞き取り結果のうち、確定した文をつなぐ */
export function transcriptOf(event: SpeechResultEvent): string {
  let text = ''
  for (let i = 0; i < event.results.length; i += 1) text += event.results[i][0]?.transcript ?? ''
  return text.trim()
}

/** 聞き取りの失敗を、画面に出す短い文にする */
export function speechErrorMessage(error: string | undefined): string {
  if (error === 'not-allowed' || error === 'service-not-allowed') return 'マイクの使用が許可されていません。ブラウザの設定で許可してください'
  if (error === 'no-speech') return '声が聞き取れませんでした。もう一度押して話してください'
  if (error === 'audio-capture') return 'マイクが見つかりませんでした'
  return '音声入力がうまくいきませんでした。もう一度お試しください'
}
