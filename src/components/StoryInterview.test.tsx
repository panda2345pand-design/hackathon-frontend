import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { StoryResponse } from '../api/assist'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import { setTokenProvider } from '../api/client'
import { STORY_TIMING, StoryInterview } from './StoryInterview'

// 試験用(作業者が書いた)答えと返事
const GEMINI: StoryResponse = {
  sentences: [
    { text: '大学の写真サークルで先輩から譲ってもらったカメラだそうです。', from: ['why'] },
    { text: '露出計が少しずれるため、明るい所では暗めに撮っていたそうです。', from: ['weak'] },
  ],
  story: '大学の写真サークルで先輩から譲ってもらったカメラだそうです。露出計が少しずれるため、明るい所では暗めに撮っていたそうです。',
  follow_up: { text: '旅行ではどんな場所を撮りましたか?' },
  dropped: 1,
  excluded_money: true,
  excluded_contact: false,
  source: 'gemini',
}

const FALLBACK: StoryResponse = {
  sentences: [{ text: '入手のきっかけ:先輩から譲ってもらった', from: ['why'] }],
  story: '・入手のきっかけ:先輩から譲ってもらった',
  follow_up: null,
  dropped: 0,
  excluded_money: false,
  excluded_contact: false,
  source: 'fallback',
}

const ITEM = { title: 'ニコン FM2', category: 'Electronics', condition: '', brand: '' }

function renderInterview(description = '', onApply = vi.fn()) {
  renderPage(<StoryInterview opened onClose={vi.fn()} item={ITEM} description={description} onApply={onApply} />)
  return onApply
}

describe('StoryInterview', () => {
  it('答えが全部空なら「答えから文にする」を押せない', async () => {
    const user = userEvent.setup()
    mockFetch({})
    renderInterview()

    const button = await screen.findByRole('button', { name: '答えから文にする' })
    expect(button).toBeDisabled()
    await user.type(screen.getByLabelText('入手のきっかけ'), '   ')
    expect(button).toBeDisabled()
    await user.type(screen.getByLabelText('気になる点'), '露出計がずれる')
    expect(button).toBeEnabled()
  })

  it('送る body は契約 A-3 の形で、空の答えと金額の項目(min_price など)は送らない', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ 'POST /ai/story': () => jsonResponse(200, FALLBACK) })
    renderInterview()

    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から譲ってもらった')
    await user.type(screen.getByLabelText('気になる点'), '露出計がずれる')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    await screen.findByText('AI 未接続(定型文)')
    const body = calls.find((c) => c.key === 'POST /ai/story')?.body
    expect(body).toEqual({
      title: 'ニコン FM2',
      category: 'Electronics',
      condition: null,
      brand: null,
      answers: [
        { id: 'why', text: '先輩から譲ってもらった' },
        { id: 'weak', text: '露出計がずれる' },
      ],
      extra_question: null,
      extra_question2: null,
    })
    expect(JSON.stringify(body)).not.toMatch(/min_price|max_price|price/)
  })

  it('文と根拠のチップを出し、dropped・excluded_money を知らせる。文を消すと見本からも消える', async () => {
    const user = userEvent.setup()
    mockFetch({ 'POST /ai/story': () => jsonResponse(200, GEMINI) })
    renderInterview()

    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    const region = await screen.findByRole('region', { name: 'AI がまとめた文' })
    expect(within(region).getByText('Gemini が作成')).toBeInTheDocument()
    expect(within(region).getByText('入手のきっかけから')).toBeInTheDocument()
    expect(within(region).getByText('気になる点から')).toBeInTheDocument()
    expect(within(region).getByText('答えに無い内容を含んでいた文を 1 件、自動で外しました')).toBeInTheDocument()
    expect(within(region).getByText('金額は文に入れていません')).toBeInTheDocument()
    expect(within(region).queryByText('連絡先は文に入れていません')).not.toBeInTheDocument()

    const preview = screen.getByTestId('story-preview')
    expect(preview.textContent).toBe(`【出品者に聞きました】\n${GEMINI.story}`)

    // 文を押すと、根拠の答えの欄が光る
    await user.click(within(region).getByText(GEMINI.sentences[1].text))
    expect(screen.getByLabelText('気になる点').closest('.assist-answer')).toHaveAttribute('data-highlight', 'true')
    expect(screen.getByLabelText('入手のきっかけ').closest('.assist-answer')).toHaveAttribute('data-highlight', 'false')

    await user.click(within(region).getAllByRole('button', { name: 'この文を消す' })[1])
    expect(screen.getByTestId('story-preview').textContent).toBe(`【出品者に聞きました】\n${GEMINI.sentences[0].text}`)
  })

  it('fallback のときは「AI 未接続」の印と添え書きを出し、見本は「・」付きの行にする', async () => {
    const user = userEvent.setup()
    mockFetch({ 'POST /ai/story': () => jsonResponse(200, FALLBACK) })
    renderInterview()

    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から譲ってもらった')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    expect(await screen.findByText('AI 未接続(定型文)')).toBeInTheDocument()
    expect(screen.getByText('AI につながらなかったため、答えをそのまま並べました')).toBeInTheDocument()
    expect(screen.getByTestId('story-preview').textContent).toBe('【出品者に聞きました】\n・入手のきっかけ:先輩から譲ってもらった')
    expect(screen.queryByText(/AI からもう1問/)).not.toBeInTheDocument()
  })

  it('follow_up に答えると、extra と extra_question を付けて呼び直す(追加の質問は 1 回だけ)', async () => {
    const user = userEvent.setup()
    let n = 0
    const { calls } = mockFetch({
      'POST /ai/story': () => {
        n += 1
        // 2 回目もわざと follow_up を返す(画面は 2 問目を出さない)
        return jsonResponse(200, n === 1 ? GEMINI : { ...GEMINI, follow_up: { text: '別の質問?' } })
      },
    })
    renderInterview()

    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    const extra = await screen.findByLabelText('深掘り1:旅行ではどんな場所を撮りましたか?')
    await user.type(extra, '京都の古い町並み')
    await user.click(screen.getByRole('button', { name: '答えを足してもう一度まとめる' }))

    await waitFor(() => expect(calls.filter((c) => c.key === 'POST /ai/story')).toHaveLength(2))
    expect(calls.filter((c) => c.key === 'POST /ai/story')[1].body).toMatchObject({
      answers: [
        { id: 'why', text: '先輩から' },
        { id: 'extra', text: '京都の古い町並み' },
      ],
      extra_question: '旅行ではどんな場所を撮りましたか?',
    })
    await waitFor(() => expect(screen.queryByRole('button', { name: '答えを足してもう一度まとめる' })).not.toBeInTheDocument())
    expect(screen.queryByText(/別の質問/)).not.toBeInTheDocument()
  })

  it('「説明文に入れる」で末尾に足した説明全体を渡す。3000 字を超えるなら渡さずに知らせる', async () => {
    const user = userEvent.setup()
    mockFetch({ 'POST /ai/story': () => jsonResponse(200, FALLBACK) })
    const onApply = renderInterview('あ'.repeat(2990))

    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))
    await screen.findByTestId('story-preview')
    await user.click(screen.getByRole('button', { name: '説明文に入れる' }))

    expect(await screen.findByText('説明が 3000 字を超えるため入れられません。文を減らしてください')).toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
  })

  it('通信に失敗しても、答えは消さない', async () => {
    const user = userEvent.setup()
    mockFetch({ 'POST /ai/story': () => jsonResponse(500, {}) })
    renderInterview()

    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    await waitFor(() => expect(screen.getByRole('button', { name: '答えから文にする' })).toBeEnabled())
    expect(screen.getByLabelText('入手のきっかけ')).toHaveValue('先輩から')
    expect(screen.queryByRole('region', { name: 'AI がまとめた文' })).not.toBeInTheDocument()
  })

  it('Gemini の文が検査で全部落ちたとき(fallback かつ dropped > 0)は、「AI 未接続」と言わず、そのとおりに伝える', async () => {
    const user = userEvent.setup()
    mockFetch({ 'POST /ai/story': () => jsonResponse(200, { ...FALLBACK, dropped: 3 }) })
    renderInterview()

    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    expect(await screen.findByText(/AI の文に答えに無い内容が入っていたため、AI の文は使わず、答えをそのまま並べました/)).toBeInTheDocument()
    expect(screen.queryByText('AI 未接続(定型文)')).not.toBeInTheDocument()
    expect(screen.queryByText(/AI につながらなかった/)).not.toBeInTheDocument()
    expect(screen.queryByText(/自動で外しました/)).not.toBeInTheDocument()
  })

  it('追加の質問に答えてあれば、主のボタン「答えから文にする」でも追加の答えを送る', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ 'POST /ai/story': () => jsonResponse(200, GEMINI) })
    renderInterview()

    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))
    await user.type(await screen.findByLabelText('深掘り1:旅行ではどんな場所を撮りましたか?'), '京都')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    await waitFor(() => expect(calls.filter((c) => c.key === 'POST /ai/story')).toHaveLength(2))
    expect(calls.filter((c) => c.key === 'POST /ai/story')[1].body).toMatchObject({
      answers: [
        { id: 'why', text: '先輩から' },
        { id: 'extra', text: '京都' },
      ],
      extra_question: '旅行ではどんな場所を撮りましたか?',
    })
  })

  it('品の種類(受験の参考書)に合わせた例を出し、深掘りの質問 2 つに答えると extra・extra2 と質問の文を送る', async () => {
    const user = userEvent.setup()
    const withTwo: StoryResponse = {
      ...GEMINI,
      follow_ups: [
        { text: '「模試」ではどの単元の点が伸びましたか?', source: 'gemini' },
        { text: '書き込みや付箋はありますか?', source: 'gemini' },
      ],
    }
    const { calls } = mockFetch({ 'POST /ai/story': () => jsonResponse(200, withTwo) })
    renderPage(
      <StoryInterview
        opened
        onClose={vi.fn()}
        item={{ title: '青チャート 数学IA 参考書', category: 'Books', condition: '', brand: '' }}
        description=""
        onApply={vi.fn()}
      />,
    )

    expect(await screen.findByText(/受験の参考書・問題集なら/)).toBeInTheDocument()
    expect(screen.getByText(/どの単元で点が伸びた\? 書き込みや付箋は\?/)).toBeInTheDocument()
    const use = screen.getByLabelText('使い方・よかった点')
    expect(use).toHaveAttribute('placeholder', '例:毎晩1時間、例題を解いた。模試で数学が伸びた')
    await user.type(use, '模試で数学が伸びた')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    expect(await screen.findByText('AI が答えを読んで、もう少し聞きたいこと')).toBeInTheDocument()
    await user.type(screen.getByLabelText('深掘り1:「模試」ではどの単元の点が伸びましたか?'), '微分')
    await user.type(screen.getByLabelText('深掘り2:書き込みや付箋はありますか?'), '付箋が20枚')
    await user.click(screen.getByRole('button', { name: '答えを足してもう一度まとめる' }))

    await waitFor(() => expect(calls.filter((c) => c.key === 'POST /ai/story')).toHaveLength(2))
    expect(calls.filter((c) => c.key === 'POST /ai/story')[1].body).toMatchObject({
      answers: [
        { id: 'use', text: '模試で数学が伸びた' },
        { id: 'extra', text: '微分' },
        { id: 'extra2', text: '付箋が20枚' },
      ],
      extra_question: '「模試」ではどの単元の点が伸びましたか?',
      extra_question2: '書き込みや付箋はありますか?',
    })
  })

  it('AI が使えず定型の質問が来たときは「定型の質問」と示す(AI が作ったように見せない)', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /ai/story': () =>
        jsonResponse(200, {
          ...FALLBACK,
          follow_up: { text: 'どんな場面で着ましたか?' },
          follow_ups: [
            { text: 'どんな場面で着ましたか?', source: 'template' },
            { text: 'サイズ感や着心地はどうでしたか?', source: 'template' },
          ],
        }),
    })
    renderPage(
      <StoryInterview
        opened
        onClose={vi.fn()}
        item={{ title: 'ダウンジャケット', category: 'Men', condition: '', brand: '' }}
        description=""
        onApply={vi.fn()}
      />,
    )
    await user.type(await screen.findByLabelText('入手のきっかけ'), '冬に買った')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))

    expect(await screen.findByText('定型の質問')).toBeInTheDocument()
    expect(screen.getByText('もう少し聞かせてください')).toBeInTheDocument()
    expect(screen.queryByText('AI が答えを読んで、もう少し聞きたいこと')).not.toBeInTheDocument()
    expect(screen.getByLabelText('深掘り2:サイズ感や着心地はどうでしたか?')).toBeInTheDocument()
  })

  it('音声入力が使えるブラウザでは、答え欄ごとに「話して入力」を出し、話した言葉を答えの後ろに足す', async () => {
    const user = userEvent.setup()
    const started: FakeRecognition[] = []
    class FakeRecognition {
      lang = ''
      interimResults = true
      continuous = true
      maxAlternatives = 0
      onresult: ((event: unknown) => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      onend: (() => void) | null = null
      start() {
        started.push(this)
      }
      stop() {
        this.onend?.()
      }
    }
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    try {
      mockFetch({})
      renderInterview()
      const buttons = await screen.findAllByRole('button', { name: /を話して入力する$/ })
      expect(buttons).toHaveLength(4)
      await user.type(screen.getByLabelText('入手のきっかけ'), '先輩から')
      await user.click(screen.getByRole('button', { name: '入手のきっかけを話して入力する' }))
      expect(started[0].lang).toBe('ja-JP')
      expect(screen.getByRole('button', { name: '入手のきっかけの音声入力を止める' })).toHaveAttribute('aria-pressed', 'true')
      act(() => {
        started[0].onresult?.({ results: [[{ transcript: '譲ってもらった' }]] })
        started[0].onend?.()
      })
      expect(screen.getByLabelText('入手のきっかけ')).toHaveValue('先輩から 譲ってもらった')
      expect(screen.getByRole('button', { name: '入手のきっかけを話して入力する' })).toHaveAttribute('aria-pressed', 'false')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('音声入力が使えないブラウザでは、ボタンを出さずに理由を短く出す', async () => {
    mockFetch({})
    renderInterview()
    expect(await screen.findByText(/このブラウザは音声入力に対応していないため/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /話して入力/ })).not.toBeInTheDocument()
  })

  it('話している途中で窓を閉じたら、聞き取りを止める', async () => {
    const user = userEvent.setup()
    const stopped: string[] = []
    class FakeRecognition {
      lang = ''
      interimResults = true
      continuous = true
      maxAlternatives = 0
      onresult: ((event: unknown) => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      onend: (() => void) | null = null
      start() {}
      stop() {
        stopped.push(this.lang)
        this.onend?.()
      }
    }
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    try {
      mockFetch({})
      function Harness() {
        const [opened, setOpened] = useState(true)
        return <StoryInterview opened={opened} onClose={() => setOpened(false)} item={ITEM} description="" onApply={vi.fn()} />
      }
      renderPage(<Harness />)
      await user.click(await screen.findByRole('button', { name: '入手のきっかけを話して入力する' }))
      expect(stopped).toHaveLength(0)
      await user.click(screen.getByRole('button', { name: 'キャンセル' }))
      await waitFor(() => expect(stopped).toEqual(['ja-JP']))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('AI を待つ間は、経った秒数と棒を出して進んでいることを見せる', async () => {
    const user = userEvent.setup()
    let release: (r: Response) => void = () => {}
    mockFetch({ 'POST /ai/story': () => new Promise<Response>((resolve) => (release = resolve)) as unknown as Response })
    renderInterview()
    await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
    await user.click(screen.getByRole('button', { name: '答えから文にする' }))
    const status = await screen.findByText(/AI が答えを読んで、紹介文と深掘りの質問を書いています… 0 秒/)
    expect(status).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'AI の文づくりの経過' })).toBeInTheDocument()
    await screen.findByText(/書いています… 1 秒/, undefined, { timeout: 2500 })
    release(jsonResponse(200, GEMINI))
    await waitFor(() => expect(screen.queryByText(/書いています…/)).not.toBeInTheDocument())
  })

  it('音声入力の説明は、声がブラウザの音声認識(Chrome では Google)に渡ることを隠さない', async () => {
    vi.stubGlobal('webkitSpeechRecognition', class {})
    try {
      mockFetch({})
      renderInterview()
      expect(await screen.findByText(/話した声は、ブラウザの音声認識\(Chrome では Google\)で文字にします。Nego は声を保存しません/)).toBeInTheDocument()
      expect(screen.queryByText(/送らず|端末の中だけ/)).not.toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('待っている途中で窓を閉じたら、秒数を数えるのを止める(開き直すと、経った秒数から続ける)', async () => {
    const user = userEvent.setup()
    mockFetch({ 'POST /ai/story': () => new Promise<Response>(() => {}) as unknown as Response })
    function Harness() {
      const [opened, setOpened] = useState(true)
      return (
        <>
          <button type="button" onClick={() => setOpened(true)}>
            開く
          </button>
          <StoryInterview opened={opened} onClose={() => setOpened(false)} item={ITEM} description="" onApply={vi.fn()} />
        </>
      )
    }
    renderPage(<Harness />)
    const set = vi.spyOn(window, 'setInterval')
    const clear = vi.spyOn(window, 'clearInterval')
    try {
      await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
      await user.click(screen.getByRole('button', { name: '答えから文にする' }))
      await screen.findByText(/書いています… 0 秒/)
      // 1 秒ごとに数える timer の id
      const ids = set.mock.results.filter((_, i) => set.mock.calls[i][1] === 1000).map((r) => r.value as number)
      expect(ids.length).toBeGreaterThan(0)
      await user.click(screen.getByRole('button', { name: 'キャンセル' }))
      await waitFor(() => expect(ids.every((id) => clear.mock.calls.some((c) => c[0] === id))).toBe(true))
      await user.click(screen.getByRole('button', { name: '開く' }))
      expect(await screen.findByText(/書いています… \d+ 秒/)).toBeInTheDocument()
    } finally {
      set.mockRestore()
      clear.mockRestore()
    }
  })

  it('サーバーの 12 秒+余裕を過ぎても返らなければ打ち切り、答えをそのまま並べる(金額・連絡先は伏せる)', async () => {
    const user = userEvent.setup()
    const saved = STORY_TIMING.clientGiveUpMs
    STORY_TIMING.clientGiveUpMs = 300
    try {
      mockFetch({
        'POST /ai/story': (init) =>
          new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
          }) as unknown as Response,
      })
      renderInterview()
      await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から 3000円で買った')
      await user.type(screen.getByLabelText('気になる点'), '090-1234-5678 まで')
      await user.click(screen.getByRole('button', { name: '答えから文にする' }))

      expect(await screen.findByText(/AI が時間内に返らなかったため、答えをそのまま並べました/)).toBeInTheDocument()
      expect(screen.queryByText(/書いています…/)).not.toBeInTheDocument()
      const preview = screen.getByTestId('story-preview')
      expect(preview).toHaveTextContent('入手のきっかけ:先輩から (金額)で買った')
      expect(preview).toHaveTextContent('気になる点:(連絡先) まで')
      expect(preview).not.toHaveTextContent(/3000|1234/)
    } finally {
      STORY_TIMING.clientGiveUpMs = saved
    }
  })

  it('打ち切ったときは、LINE・インスタの ID も伏せる(別製品レビュー 2-1)', async () => {
    const user = userEvent.setup()
    const saved = STORY_TIMING.clientGiveUpMs
    STORY_TIMING.clientGiveUpMs = 300
    try {
      mockFetch({
        'POST /ai/story': (init) =>
          new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
          }) as unknown as Response,
      })
      renderInterview()
      await user.type(await screen.findByLabelText('入手のきっかけ'), 'LINE ID: fuuta_cam に連絡')
      await user.type(screen.getByLabelText('気になる点'), 'インスタ fuuta.photo で写真あり')
      await user.click(screen.getByRole('button', { name: '答えから文にする' }))
      const preview = await screen.findByTestId('story-preview')
      expect(preview).not.toHaveTextContent(/fuuta/)
      expect(preview).toHaveTextContent('(連絡先)')
      expect(screen.getByText('連絡先は文に入れていません')).toBeInTheDocument()
    } finally {
      STORY_TIMING.clientGiveUpMs = saved
    }
  })

  it('ログインのトークンの取得が止まっても、打ち切りの時間で答えを並べる(別製品レビュー 2-2)', async () => {
    const user = userEvent.setup()
    const saved = STORY_TIMING.clientGiveUpMs
    STORY_TIMING.clientGiveUpMs = 300
    setTokenProvider(() => new Promise<string | null>(() => {}))
    try {
      mockFetch({})
      renderInterview()
      await user.type(await screen.findByLabelText('入手のきっかけ'), '先輩から')
      await user.click(screen.getByRole('button', { name: '答えから文にする' }))
      expect(await screen.findByText(/AI が時間内に返らなかったため、答えをそのまま並べました/)).toBeInTheDocument()
      expect(screen.getByTestId('story-preview')).toHaveTextContent('入手のきっかけ:先輩から')
    } finally {
      STORY_TIMING.clientGiveUpMs = saved
      setTokenProvider(() => Promise.resolve(null))
    }
  })
})
