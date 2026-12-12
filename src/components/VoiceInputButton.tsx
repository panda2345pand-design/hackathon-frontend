import { Button, Text } from '@mantine/core'
import { IconMicrophone, IconPlayerStopFilled } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { createJaRecognition, speechErrorMessage, type SpeechRecognitionLike, transcriptOf } from '../lib/speech'

interface VoiceInputButtonProps {
  /** 何の欄に入れるか(読み上げ用の名前に使う) */
  target: string
  /** 聞き取った文。呼び出し側が答え欄の後ろに足す */
  onText: (text: string) => void
  disabled?: boolean
  /** false になったら聞き取りを止める(窓を閉じたとき。窓の中身は閉じても残るため、外れたときの後始末だけでは止まらない) */
  active?: boolean
}

/** 押して話すと、答え欄に文字が入る。使えないブラウザでは呼び出し側がこの部品を出さない */
export function VoiceInputButton({ target, onText, disabled, active = true }: VoiceInputButtonProps) {
  const recRef = useRef<SpeechRecognitionLike | null>(null)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 部品が外れたら聞き取りも止める
  useEffect(() => () => recRef.current?.stop(), [])
  // 窓を閉じたら止める
  useEffect(() => {
    if (!active) recRef.current?.stop()
  }, [active])

  const toggle = () => {
    if (listening) {
      recRef.current?.stop()
      return
    }
    recRef.current?.stop() // 前の聞き取りが残っていれば止めてから始める
    const rec = createJaRecognition()
    if (!rec) {
      setError('このブラウザは音声入力に対応していません')
      return
    }
    rec.onresult = (event) => {
      const text = transcriptOf(event)
      if (text) onText(text)
    }
    rec.onerror = (event) => setError(speechErrorMessage(event.error))
    rec.onend = () => setListening(false)
    recRef.current = rec
    setError(null)
    setListening(true)
    try {
      rec.start()
    } catch {
      setListening(false)
      setError(speechErrorMessage(undefined))
    }
  }

  return (
    <div>
      <Button
        type="button"
        size="md"
        variant={listening ? 'filled' : 'light'}
        color={listening ? 'red' : undefined}
        onClick={toggle}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={listening ? `${target}の音声入力を止める` : `${target}を話して入力する`}
        leftSection={listening ? <IconPlayerStopFilled size={18} aria-hidden /> : <IconMicrophone size={20} aria-hidden />}
        className="voice-button"
      >
        {listening ? '聞いています…(押すと止める)' : '話して入力'}
      </Button>
      {error && (
        <Text size="xs" c="red" mt={4} role="alert">
          {error}
        </Text>
      )}
    </div>
  )
}
