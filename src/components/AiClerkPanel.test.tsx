import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import type { AiClerkReply } from '../types'
import { AiClerkPanel } from './AiClerkPanel'

const DISCLAIMER = '商品の説明と価格予測モデルをもとに AI 専属店員が回答しています(出品者の最低価格は知りません)。'

const PITCH: AiClerkReply = {
  reply: 'さあ皆さん、今日の目玉はこちら!定価の半額以下で、まだまだ現役です!',
  highlights: ['相場より 1,200 円お得', '付属品そろってます'],
  disclaimer: DISCLAIMER,
  source: 'gemini',
}

const QA: AiClerkReply = {
  reply: '目立つ傷はありませんが、箱に小さなへこみがあります。',
  highlights: [],
  disclaimer: DISCLAIMER,
  source: 'fallback',
}

function renderPanel(auth = {}) {
  renderPage(<AiClerkPanel itemId="i1" itemTitle="Nintendo Switch Case" />, '/', auth)
}

describe('AiClerkPanel', () => {
  it('見出しと「出品者へのコメント不要」が出て、開いただけでは API を呼ばない', () => {
    const { calls } = mockFetch({})
    renderPanel()

    expect(screen.getByRole('heading', { name: 'AI 専属店員に聞く' })).toBeInTheDocument()
    expect(screen.getByText('出品者へのコメント不要・その場で回答')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('推しトーク: mode=pitch で呼び、売り込みの文とハイライトと注意書きを出す', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ 'POST /items/i1/ai-clerk': () => jsonResponse(200, PITCH) })
    renderPanel()

    await user.click(screen.getByRole('button', { name: /AI 店員の推しトークを見る/ }))

    expect(await screen.findByText(PITCH.reply)).toBeInTheDocument()
    expect(screen.getByText('AI 店員の推しトーク')).toBeInTheDocument()
    const list = screen.getByRole('list')
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(PITCH.highlights)
    expect(screen.getByText(DISCLAIMER)).toBeInTheDocument()
    expect(screen.getByText('Gemini が作成')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /items/i1/ai-clerk')?.body).toEqual({ question: '', mode: 'pitch' })
  })

  it('ワンタップ質問: 押した質問を mode=qa で送り、質問と答えを並べる(ログインしていなくても使える)', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ 'POST /items/i1/ai-clerk': () => jsonResponse(200, QA) })
    renderPanel({ status: 'signedOut', user: null })

    const quick = screen.getByRole('group', { name: 'ワンタップで質問する' })
    expect(within(quick).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'この価格はお得？',
      '状態や注意点は？',
      'どんな人におすすめ？',
    ])
    await user.click(within(quick).getByRole('button', { name: '状態や注意点は？' }))

    expect(await screen.findByText(QA.reply)).toBeInTheDocument()
    expect(screen.getAllByText('状態や注意点は？')).toHaveLength(2)
    expect(screen.getByText('AI 未接続(定型文)')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /items/i1/ai-clerk')?.body).toEqual({
      question: '状態や注意点は？',
      mode: 'qa',
    })
  })

  it('自由入力: 書いた質問を送り、送れたら入力欄を空にする。空のときは送らない', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ 'POST /items/i1/ai-clerk': () => jsonResponse(200, QA) })
    renderPanel()

    await user.click(screen.getByRole('button', { name: '送信' }))
    expect(screen.getByRole('alert')).toHaveTextContent('質問を入力してください')
    expect(calls).toHaveLength(0)

    const input = screen.getByRole('textbox', { name: 'AI 店員への質問' })
    await user.type(input, '  付属品はありますか？ ')
    await user.click(screen.getByRole('button', { name: '送信' }))

    expect(await screen.findByText(QA.reply)).toBeInTheDocument()
    expect(input).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /items/i1/ai-clerk')?.body).toEqual({
      question: '付属品はありますか？',
      mode: 'qa',
    })
  })

  it('エラー: サーバーの文を出し、もう一度押せる', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /items/i1/ai-clerk': () =>
        jsonResponse(429, { detail: { code: 'rate_limited', message: '少し時間をおいてから、もう一度お試しください。' } }),
    })
    renderPanel()

    await user.click(screen.getByRole('button', { name: /AI 店員の推しトークを見る/ }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('AI 店員が答えられませんでした')
    expect(alert).toHaveTextContent('少し時間をおいてから、もう一度お試しください。')
    expect(screen.getByRole('button', { name: /AI 店員の推しトークを見る/ })).toBeEnabled()
  })
})
