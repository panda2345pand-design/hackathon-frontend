import { Alert, Badge, Button, Group, Loader, Stack, Text, TextInput, UnstyledButton } from '@mantine/core'
import { IconMessageChatbot, IconSend } from '@tabler/icons-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { ApiError, askAiClerk } from '../api'
import { errorMessage } from '../lib/errors'
import { prefersReducedMotion } from '../lib/motion'
import type { AiClerkMode, AiClerkReply } from '../types'
import { AiSourceBadge } from './AiSourceBadge'

/** ワンタップで聞ける質問(フリマで買う前によく気になること) */
const QUICK_QUESTIONS = ['この価格はお得？', '状態や注意点は？', 'どんな人におすすめ？'] as const

const MAX_QUESTION = 200

interface Exchange {
  id: number
  mode: AiClerkMode
  /** 買い手の質問(推しトークのときは null) */
  question: string | null
  answer: AiClerkReply
}

interface AiClerkPanelProps {
  itemId: string
  itemTitle: string
}

/**
 * 商品ページの「AI 専属店員」。出品者にコメントを書かなくても、AI がその場で答える(ログイン不要)。
 * - 推しトーク(mode = pitch): 店員が商品を売り込む
 * - 質問(mode = qa): ワンタップの質問か、自由に書いた質問に答える
 * 出品者の最低価格は AI に渡していない(サーバーの契約)。そのことを答えの下にいつも書く。
 */
export function AiClerkPanel({ itemId, itemTitle }: AiClerkPanelProps) {
  const [log, setLog] = useState<Exchange[]>([])
  const [pending, setPending] = useState<{ mode: AiClerkMode; question: string | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const nextId = useRef(1)
  const endRef = useRef<HTMLDivElement>(null)

  // 新しい答えが出たら、画面の外に出ないように見える位置まで動かす
  useEffect(() => {
    if (log.length === 0 && !pending) return
    endRef.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [log.length, pending])

  const ask = async (mode: AiClerkMode, question: string | null) => {
    if (pending) return
    setError(null)
    setPending({ mode, question })
    try {
      const answer = await askAiClerk(itemId, { mode, question: question ?? '' })
      setLog((prev) => [...prev, { id: nextId.current++, mode, question, answer }])
      if (mode === 'qa') setText('')
    } catch (e) {
      // 店員の API が無い(古いバックエンド)ときは、英語の「Not Found」ではなく分かる言葉で出す
      setError(
        e instanceof ApiError && e.status === 404
          ? 'AI 専属店員はいま準備中です。少し時間をおいてから、もう一度お試しください。'
          : errorMessage(e),
      )
    } finally {
      setPending(null)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const q = text.trim()
    if (!q) {
      setError('質問を入力してください')
      return
    }
    void ask('qa', q)
  }

  const busy = pending !== null

  return (
    <section className="ai-clerk" aria-labelledby="ai-clerk-heading">
      <div className="ai-clerk__head">
        <span className="ai-clerk__avatar" aria-hidden>
          <IconMessageChatbot size={22} />
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <Group gap={8} align="center">
            <Text component="h2" fw={700} fz="lg" id="ai-clerk-heading" m={0}>
              AI 専属店員に聞く
            </Text>
            <Badge size="sm" variant="filled" className="ai-clerk__badge" tt="none">
              出品者へのコメント不要・その場で回答
            </Badge>
          </Group>
          <Text size="xs" c="dimmed" mt={4} lineClamp={1}>
            「{itemTitle}」の担当 AI が、気まずさゼロでお答えします
          </Text>
        </div>
      </div>

      <Button
        className="ai-clerk__pitch"
        fullWidth
        size="md"
        onClick={() => void ask('pitch', null)}
        disabled={busy}
      >
        ✨ AI 店員の推しトークを見る
      </Button>

      <Group gap={8} mt="sm" role="group" aria-label="ワンタップで質問する">
        {QUICK_QUESTIONS.map((q) => (
          <UnstyledButton key={q} className="ai-clerk__chip" onClick={() => void ask('qa', q)} disabled={busy}>
            {q}
          </UnstyledButton>
        ))}
      </Group>

      {(log.length > 0 || pending) && (
        <Stack gap="sm" mt="md" className="ai-clerk__log" aria-live="polite">
          {log.map((ex) => (
            <ClerkExchange key={ex.id} exchange={ex} />
          ))}
          {pending && (
            <>
              {pending.question && <div className="ai-clerk__q">{pending.question}</div>}
              <Group gap={8} className="ai-clerk__a ai-clerk__a--typing" role="status" aria-label="AI 店員が答えを書いています">
                <Loader size="xs" type="dots" />
                <Text size="sm" c="dimmed">
                  {pending.mode === 'pitch' ? '推しトークを準備しています…' : '答えを書いています…'}
                </Text>
              </Group>
            </>
          )}
          <div ref={endRef} />
        </Stack>
      )}

      {error && (
        <Alert color="red" variant="light" role="alert" title="AI 店員が答えられませんでした" mt="md">
          {error}
        </Alert>
      )}

      <form onSubmit={submit} className="ai-clerk__form">
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <TextInput
            style={{ flex: 1 }}
            radius="xl"
            aria-label="AI 店員への質問"
            placeholder="気になることを入力してください"
            value={text}
            maxLength={MAX_QUESTION}
            onChange={(e) => setText(e.currentTarget.value)}
            enterKeyHint="send"
          />
          <Button type="submit" radius="xl" loading={pending?.mode === 'qa'}
            disabled={busy}
            leftSection={<IconSend size={16} aria-hidden />}>
            送信
          </Button>
        </Group>
        <Text size="xs" c="dimmed" mt={6}>
          ログインしなくても使えます。質問は出品者には届きません。
        </Text>
      </form>
    </section>
  )
}

function ClerkExchange({ exchange }: { exchange: Exchange }) {
  const { answer, question, mode } = exchange
  // 古い・別のバックエンドで項目が欠けても落ちないようにする
  const highlights = answer.highlights ?? []
  const disclaimer = answer.disclaimer || '出品者の最低価格は、AI 店員も知りません。'
  return (
    <>
      {question && <div className="ai-clerk__q">{question}</div>}
      <div className={`ai-clerk__a${mode === 'pitch' ? ' ai-clerk__a--pitch' : ''}`}>
        {mode === 'pitch' && (
          <Text size="xs" fw={700} className="ai-clerk__label">
            AI 店員の推しトーク
          </Text>
        )}
        <Text size="sm" lh={1.75} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {answer.reply}
        </Text>
        {highlights.length > 0 && (
          <ul className="ai-clerk__highlights">
            {highlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        )}
        <Group gap={6} mt={8} align="center" wrap="wrap">
          <AiSourceBadge source={answer.source} />
          <Text size="xs" c="dimmed" style={{ flex: '1 1 200px' }}>
            {disclaimer}
          </Text>
        </Group>
      </div>
    </>
  )
}
