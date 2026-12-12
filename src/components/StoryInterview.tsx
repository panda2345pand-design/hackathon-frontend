import { ActionIcon, Alert, Badge, Button, Group, Modal, Paper, Progress, Stack, Text, Textarea } from '@mantine/core'
import { IconSparkles, IconX } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import {
  aiStory,
  STORY_QUESTIONS,
  storyLabel,
  type StoryAnswer,
  type StoryFollowUp,
  type StoryQuestionId,
  type StoryResponse,
  type StorySentence,
} from '../api/assist'
import { notifyError } from '../lib/errors'
import { appendStorySection, buildStorySection } from '../lib/storySection'
import { speechSupported } from '../lib/speech'
import { itemKind, STORY_HINTS } from '../lib/storyHints'
import '../styles/assist.css'
import { AiSourceBadge } from './AiSourceBadge'
import { VoiceInputButton } from './VoiceInputButton'

const ANSWER_LIMIT = 300

/** AI に渡す商品の情報(出品フォームの値)。金額の項目は持たない */
export interface StoryItemInfo {
  title: string
  category: string
  condition: string
  brand: string
}

interface StoryInterviewProps {
  opened: boolean
  onClose: () => void
  item: StoryItemInfo
  /** 今の「商品の説明」 */
  description: string
  /** 出品者が「説明文に入れる」を押したときだけ呼ぶ。足したあとの説明全体と、足したかたまりを渡す */
  onApply: (nextDescription: string, section: string) => void
}

type Answers = Record<StoryQuestionId, string>

const EMPTY_ANSWERS: Answers = { why: '', use: '', weak: '', pass: '', extra: '', extra2: '' }
const EXTRA_IDS = ['extra', 'extra2'] as const

const orNull = (value: string) => value.trim() || null

/** サーバーがあきらめるまでの秒数(backend の STORY_GIVE_UP_SECONDS) */
const GIVE_UP_SECONDS = 12

/** 画面の側で打ち切るまでの時間。サーバーは 12 秒で答えを並べた返事を返すので、通信の遅れ(起動直後など)の余裕を 6 秒足す。
 * テストで短くできるように、書きかえられる入れ物にしておく */
export const STORY_TIMING = { clientGiveUpMs: (GIVE_UP_SECONDS + 6) * 1000 }

// 画面の側で打ち切ったときに答えを並べる前に、金額・連絡先を伏せる(サーバーの mask より粗く、安全な側に倒す:
// 3 桁以上の数字は全部「(金額)」にする)。サーバーに届かなかったので、サーバーの検査は通っていない
// LINE・インスタなどの ID は backend の _CONTACT と同じ形(「LINE ID: fuuta_cam」「インスタ fuuta.photo」。「オンライン」の「ライン」は見ない)
const CONTACT_PATTERN =
  /[\w.+-]+@[\w-]+\.[\w.]+|https?:\/\/\S+|www\.\S+|@[A-Za-z0-9_.]{2,}|(?<![A-Za-z])(?:line|instagram|insta|twitter|tiktok|id)(?![A-Za-z])\s*(?:id)?[^A-Za-z0-9\n。]{0,4}?[A-Za-z0-9_.-]{3,}|(?<![ァ-ヴー])(?:ライン|インスタグラム|インスタ|ツイッター)\s*(?:id)?[^A-Za-z0-9\n。]{0,4}?[A-Za-z0-9_.-]{3,}|\(?0\d{1,4}\)?[\s\-ー−]?\d{1,4}[\s\-ー−]?\d{3,4}/gi
const MONEY_PATTERN = /[¥$]\s*\d[\d,.]*\s*[万千]?|\d[\d,.]*\s*[万千]?\s*(?:円|ドル)|\d[\d,.]*\s*[万千]|\d{3,}|[一二三四五六七八九十百千万]+円/g

function maskLocally(text: string): { text: string; money: boolean; contact: boolean } {
  const normalized = text.normalize('NFKC')
  const noContact = normalized.replace(CONTACT_PATTERN, '(連絡先)')
  const masked = noContact.replace(MONEY_PATTERN, '(金額)')
  return { text: masked, contact: noContact !== normalized, money: masked !== noContact }
}

/** 画面の側で打ち切ったときの返事。答え(伏せた後)を「label:答え」で並べるだけ(サーバーの fallback と同じ形) */
function localFallback(answers: StoryAnswer[]): StoryResponse {
  const masked = answers.map((a) => ({ id: a.id, ...maskLocally(a.text) }))
  const sentences: StorySentence[] = masked.map((a) => ({ text: `${storyLabel(a.id)}:${a.text}`, from: [a.id] }))
  return {
    sentences,
    story: sentences.map((s) => `・${s.text}`).join('\n'),
    follow_up: null,
    follow_ups: [],
    dropped: 0,
    excluded_money: masked.some((a) => a.money),
    excluded_contact: masked.some((a) => a.contact),
    source: 'fallback',
  }
}

/** AI を待つ間の表示。経った秒数と、12 秒までの棒を動かして、止まっていないことを見せる。
 * 窓を閉じている間(active=false)は数えない。秒数は始めた時刻から出すので、開き直すと経った秒数から続く */
function StoryWaiting({ since, active }: { since: number; active: boolean }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return (
    <Stack gap={4} role="status" aria-live="polite">
      <Text size="sm" c="dimmed">
        AI が答えを読んで、紹介文と深掘りの質問を書いています… {seconds} 秒
      </Text>
      <Progress
        value={Math.min(100, (seconds / GIVE_UP_SECONDS) * 100)}
        size="sm"
        animated
        aria-label="AI の文づくりの経過"
      />
      {seconds >= 8 && (
        <Text size="xs" c="dimmed">
          {seconds < GIVE_UP_SECONDS
            ? `混み合っています。${GIVE_UP_SECONDS} 秒を過ぎたら、答えをそのまま並べて先に進めます`
            : 'まもなく、答えをそのまま並べて先に進めます'}
        </Text>
      )}
    </Stack>
  )
}

function InterviewBody({ opened, onClose, item, description, onApply }: StoryInterviewProps) {
  // 答えはこの画面の中だけに持つ(ブラウザの保存領域には残さない)
  const [answers, setAnswers] = useState<Answers>(EMPTY_ANSWERS)
  // 深掘りの質問(最初の返事の follow_ups。1 回だけ)
  const [followUps, setFollowUps] = useState<StoryFollowUp[] | null>(null)
  const [extraSent, setExtraSent] = useState(false)
  const [loading, setLoading] = useState(false)
  /** 待ち始めた時刻(待っていないときは null) */
  const [loadingSince, setLoadingSince] = useState<number | null>(null)
  /** 画面の側で打ち切って、答えを並べたか */
  const [timedOut, setTimedOut] = useState(false)
  const [result, setResult] = useState<StoryResponse | null>(null)
  const [sentences, setSentences] = useState<StorySentence[]>([])
  const [active, setActive] = useState<number | null>(null)
  const [tooLong, setTooLong] = useState(false)

  const hint = STORY_HINTS[itemKind(item.title, item.category)]
  const canSpeak = speechSupported()
  const filled = STORY_QUESTIONS.some((q) => answers[q.id].trim())
  const extraFilled = EXTRA_IDS.some((id, i) => followUps?.[i] && answers[id].trim())
  const highlighted = new Set(active !== null ? (sentences[active]?.from ?? []) : [])

  const setAnswer = (id: StoryQuestionId, text: string) => setAnswers((prev) => ({ ...prev, [id]: text }))
  // 話した言葉は、今の答えの後ろに足す(300 字で切る)
  const appendSpoken = (id: StoryQuestionId, text: string) =>
    setAnswers((prev) => ({ ...prev, [id]: (prev[id].trim() ? `${prev[id].trim()} ${text}` : text).slice(0, ANSWER_LIMIT) }))

  const generate = async (withExtra: boolean) => {
    const sent: StoryAnswer[] = STORY_QUESTIONS.filter((q) => answers[q.id].trim()).map((q) => ({
      id: q.id,
      text: answers[q.id].trim(),
    }))
    // 答えてある深掘りだけを送る(質問の文も一緒に。サーバーは質問と答えを組にして AI に渡す)
    const extras = withExtra ? EXTRA_IDS.filter((id, i) => followUps?.[i] && answers[id].trim()) : []
    for (const id of extras) sent.push({ id, text: answers[id].trim() })
    const includeExtra = extras.length > 0
    setLoading(true)
    setLoadingSince(Date.now())
    setTimedOut(false)
    const controller = new AbortController()
    // 時間で打ち切る。fetch を止めるだけでは、その前のトークンの取得が止まっているときに待ち続けるので、待つこと自体も打ち切る
    let timer = 0
    const giveUp = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => {
        controller.abort()
        reject(new DOMException('打ち切り', 'AbortError'))
      }, STORY_TIMING.clientGiveUpMs)
    })
    try {
      const request = aiStory(
        {
        title: item.title.trim(),
        category: orNull(item.category),
        condition: orNull(item.condition),
        brand: orNull(item.brand),
        answers: sent,
        extra_question: extras.includes('extra') ? (followUps?.[0]?.text ?? null) : null,
        extra_question2: extras.includes('extra2') ? (followUps?.[1]?.text ?? null) : null,
        },
        controller.signal,
      )
      const res = await Promise.race([request, giveUp])
      setResult(res)
      setSentences(res.sentences)
      setActive(null)
      setTooLong(false)
      if (includeExtra) setExtraSent(true)
      // 深掘りの質問は 1 回だけ(古いサーバーは follow_up だけを返す)
      else if (!extraSent && followUps === null) {
        const ups = res.follow_ups ?? (res.follow_up ? [{ text: res.follow_up.text, source: 'gemini' as const }] : [])
        if (ups.length > 0) setFollowUps(ups.slice(0, 2))
      }
    } catch (error) {
      if (controller.signal.aborted) {
        // サーバーの打ち切り(12 秒)+余裕を過ぎても返らなかった。画面の約束どおり、答えをそのまま並べる
        const res = localFallback(sent)
        setResult(res)
        setSentences(res.sentences)
        setActive(null)
        setTooLong(false)
        setTimedOut(true)
      } else {
        // 答えは消さない(もう一度押せる)
        notifyError(error, '文を作れませんでした')
      }
    } finally {
      window.clearTimeout(timer)
      setLoading(false)
      setLoadingSince(null)
    }
  }

  const removeSentence = (index: number) => {
    setSentences((prev) => prev.filter((_, i) => i !== index))
    setActive(null)
    setTooLong(false)
  }

  const preview = result && sentences.length > 0 ? buildStorySection(sentences.map((s) => s.text), result.source) : null

  const apply = () => {
    if (!preview) return
    const next = appendStorySection(description, preview)
    if (next === null) {
      setTooLong(true)
      return
    }
    onApply(next, preview)
    // 入れた文は見本から下げる(続けてもう一度入れて重ならないように)。答えは残す
    setResult(null)
    setSentences([])
    setActive(null)
  }

  const answerField = (id: StoryQuestionId, label: string, question?: string, placeholder?: string) => (
    <div key={id} className="assist-answer" data-highlight={highlighted.has(id)}>
      <Textarea
        label={label}
        description={question}
        placeholder={placeholder}
        autosize
        minRows={2}
        maxRows={6}
        maxLength={ANSWER_LIMIT}
        value={answers[id]}
        onChange={(event) => setAnswer(id, event.currentTarget.value)}
      />
      {canSpeak && (
        <div className="assist-voice">
          <VoiceInputButton
            target={label}
            onText={(text) => appendSpoken(id, text)}
            disabled={loading}
            active={opened}
          />
        </div>
      )}
    </div>
  )

  return (
    <Stack gap="md">
      <Text size="sm">
        答えた内容だけを使って、AI が紹介文にします。金額や連絡先は書かないでください(書いても文には入りません)
      </Text>
      {canSpeak ? (
        <Text size="xs" c="dimmed">
          「話して入力」を押すと、話した言葉が答え欄に入ります。話した声は、ブラウザの音声認識(Chrome では Google)で文字にします。Nego は声を保存しません
        </Text>
      ) : (
        <Text size="xs" c="dimmed" role="note">
          このブラウザは音声入力に対応していないため、文字で入力してください(Chrome・Safari では話して入力できます)
        </Text>
      )}

      <Paper withBorder p="xs" radius="md" className="assist-hint" aria-label="この品で書くと伝わること">
        <Text size="sm">
          <Text span fw={600}>
            {hint.name}なら
          </Text>
          :「{hint.ask}」のような、使った人にしかわからないことを書くと伝わります
        </Text>
      </Paper>

      {STORY_QUESTIONS.map((q) => answerField(q.id, q.label, q.question, hint.examples[q.id]))}

      {followUps !== null && (
        <Stack gap={6} role="group" aria-label="深掘りの質問">
          <Group gap="xs">
            <Text size="sm" fw={600}>
              {followUps.some((f) => f.source === 'gemini') ? 'AI が答えを読んで、もう少し聞きたいこと' : 'もう少し聞かせてください'}
            </Text>
            {followUps.every((f) => f.source === 'template') && (
              <Badge variant="light" color="gray" size="sm" radius="sm">
                定型の質問
              </Badge>
            )}
          </Group>
          {followUps.map((f, i) => answerField(EXTRA_IDS[i], `深掘り${i + 1}:${f.text}`))}
          {!extraSent && (
            <Group>
              <Button variant="light" size="xs" disabled={!extraFilled || loading} onClick={() => generate(true)}>
                答えを足してもう一度まとめる
              </Button>
            </Group>
          )}
        </Stack>
      )}

      <Group>
        <Button
          onClick={() => generate(true)}
          disabled={!filled}
          loading={loading}
          leftSection={<IconSparkles size={16} aria-hidden />}
        >
          答えから文にする
        </Button>
      </Group>
      {loading && loadingSince !== null && <StoryWaiting since={loadingSince} active={opened} />}

      {result && (
        <Stack gap="sm" aria-label="AI がまとめた文" role="region">
          {result.source === 'fallback' && result.dropped > 0 ? (
            // Gemini は答えたが、答えに無い内容が入っていたので全部外した(AI 未接続ではない)
            <Text size="sm" c="dimmed">
              AI の文に答えに無い内容が入っていたため、AI の文は使わず、答えをそのまま並べました。答えを足して、もう一度まとめることもできます
            </Text>
          ) : (
            <Group gap="xs">
              <AiSourceBadge source={result.source} />
              {result.source === 'fallback' && (
                <Text size="sm" c="dimmed">
                  {timedOut
                    ? 'AI が時間内に返らなかったため、答えをそのまま並べました。もう一度まとめることもできます'
                    : 'AI につながらなかったため、答えをそのまま並べました'}
                </Text>
              )}
            </Group>
          )}
          {result.source === 'gemini' && result.dropped > 0 && (
            <Text size="sm" c="dimmed">
              答えに無い内容を含んでいた文を {result.dropped} 件、自動で外しました
            </Text>
          )}
          {result.excluded_money && (
            <Text size="sm" c="dimmed">
              金額は文に入れていません
            </Text>
          )}
          {result.excluded_contact && (
            <Text size="sm" c="dimmed">
              連絡先は文に入れていません
            </Text>
          )}

          {sentences.length === 0 ? (
            <Text size="sm" c="dimmed">
              入れる文がありません。答えを足して、もう一度まとめてください。
            </Text>
          ) : (
            <Stack gap={6} component="ul" m={0} p={0} style={{ listStyle: 'none' }}>
              {sentences.map((sentence, index) => (
                <li
                  key={`${index}-${sentence.text}`}
                  className="assist-sentence"
                  data-active={active === index}
                  tabIndex={0}
                  onClick={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  onMouseEnter={() => setActive(index)}
                >
                  <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
                    <Text size="sm">{sentence.text}</Text>
                    <Group gap={4}>
                      {sentence.from.map((id) => (
                        <Badge key={id} variant="light" size="sm" radius="sm">
                          {storyLabel(id)}から
                        </Badge>
                      ))}
                    </Group>
                  </Stack>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label="この文を消す"
                    onClick={(event) => {
                      event.stopPropagation()
                      removeSentence(index)
                    }}
                  >
                    <IconX size={16} aria-hidden />
                  </ActionIcon>
                </li>
              ))}
            </Stack>
          )}

          {preview && (
            <div>
              <Text size="xs" fw={600} c="dimmed" mb={4}>
                説明欄の末尾に入る文の見本
              </Text>
              <Paper withBorder p="sm" bg="var(--mantine-color-gray-0)">
                <Text className="assist-preview" data-testid="story-preview">
                  {preview}
                </Text>
              </Paper>
            </div>
          )}
        </Stack>
      )}

      {tooLong && (
        <Alert color="red" variant="light" role="alert">
          説明が 3000 字を超えるため入れられません。文を減らしてください
        </Alert>
      )}

      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={onClose}>
          キャンセル
        </Button>
        <Button onClick={apply} disabled={!preview}>
          説明文に入れる
        </Button>
      </Group>
    </Stack>
  )
}

/** 決まった 4 問に答えると、AI が答えだけを使って紹介文にし、答えの言葉を拾った深掘りの質問を 1〜2 個出す。出品者が承認したときだけ説明欄に足す */
export function StoryInterview({ opened, onClose, ...rest }: StoryInterviewProps) {
  // 一度開いたら中身を残す(閉じても答えと結果が消えないように)。外側を押す・Esc では閉じない
  const [started, setStarted] = useState(false)
  if (opened && !started) setStarted(true)
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title="インタビューに答えて説明を深める"
      size="lg"
      keepMounted
      keepMountedMode="display-none"
      // 開く動きを無くす。display: none のまま Mantine がフォーカスの行き先を探して見つけられず、
      // キーボードの位置が窓の後ろに残るのを防ぐ
      transitionProps={{ duration: 0 }}
      closeOnClickOutside={false}
      closeOnEscape={false}
      closeButtonProps={{ 'aria-label': '閉じる' }}
    >
      {started && <InterviewBody opened={opened} onClose={onClose} {...rest} />}
    </Modal>
  )
}
