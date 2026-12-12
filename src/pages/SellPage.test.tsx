import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { notifications } from '@mantine/notifications'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import type { DescribeImageResponse, PriceEstimate } from '../types'
import { SellPage } from './SellPage'

// 写真の縮小は canvas を使うので、テスト環境(jsdom)では動かない。縮小した結果だけを差しかえる
const downscaled: Blob[] = []
vi.mock('../lib/image', () => ({
  downscaleImage: async (file: Blob) => {
    downscaled.push(file)
    return new Blob(['small-jpeg'], { type: 'image/jpeg' })
  },
}))

const CATEGORIES = { categories: ['家電', '本'], conditions: ['新品', '目立った傷なし'] }

function renderSell() {
  return renderPage(
    <Routes>
      <Route path="/sell" element={<SellPage />} />
      <Route path="/items/:id" element={<p>商品ページ</p>} />
    </Routes>,
    '/sell',
  )
}

/** カテゴリの読み込みを待ってから、必須の項目を埋める */
async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('option', { name: '家電' })
  await user.type(screen.getByLabelText(/商品名/), '処方薬 まとめ売り')
  await user.selectOptions(screen.getByLabelText(/カテゴリ/), '家電')
  await user.selectOptions(screen.getByLabelText(/状態/), '新品')
}

describe('SellPage', () => {
  it('出品禁止(422 prohibited)のとき、理由を大きく出して入力内容を残す', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /items': () =>
        jsonResponse(422, {
          detail: { code: 'prohibited', message: '医薬品は出品できません(禁止されている品目です)' },
        }),
    })
    renderSell()

    await fillRequired(user)
    await user.type(screen.getByLabelText(/商品の説明/), '飲み残しの薬です')
    await user.type(screen.getByLabelText(/^価格/), '1500')
    await user.click(screen.getByRole('button', { name: '出品する' }))

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('この商品は出品できません')).toBeInTheDocument()
    expect(within(alert).getByText('医薬品は出品できません(禁止されている品目です)')).toBeInTheDocument()

    // サーバーには入力どおりに送っている(金額は整数の円)
    expect(calls.find((c) => c.key === 'POST /items')?.body).toEqual({
      title: '処方薬 まとめ売り',
      description: '飲み残しの薬です',
      category: '家電',
      condition: '新品',
      price: 1500,
    })

    // 入力内容は消えていないし、商品ページへも移動していない
    expect(screen.getByLabelText(/商品名/)).toHaveValue('処方薬 まとめ売り')
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('飲み残しの薬です')
    expect(screen.getByLabelText(/カテゴリ/)).toHaveValue('家電')
    expect(screen.getByLabelText(/状態/)).toHaveValue('新品')
    expect(screen.getByLabelText(/^価格/)).toHaveValue('¥1,500')
    expect(screen.queryByText('商品ページ')).not.toBeInTheDocument()
  })

  it('必須の項目が空なら API を呼ばずにエラーを出す', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ 'GET /categories': () => jsonResponse(200, CATEGORIES) })
    renderSell()

    await screen.findByRole('option', { name: '家電' })
    await user.click(screen.getByRole('button', { name: '出品する' }))

    expect(await screen.findByText('商品名を入力してください')).toBeInTheDocument()
    expect(screen.getByText('価格を 1 円以上の整数で入力してください')).toBeInTheDocument()
    expect(calls.some((c) => c.key === 'POST /items')).toBe(false)
  })

  it('AI の説明文が fallback のときは「AI 未接続(定型文)」と表示する', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /ai/describe': () => jsonResponse(200, { description: '定型の説明文です。', source: 'fallback' }),
    })
    renderSell()

    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'AI で説明文を書く' }))

    await waitFor(() => expect(screen.getByLabelText(/商品の説明/)).toHaveValue('定型の説明文です。'))
    expect(screen.getByText('AI 未接続(定型文)')).toBeInTheDocument()
    expect(screen.queryByText('Gemini が作成')).not.toBeInTheDocument()
  })

  it('「この価格を使う」でサーバーの予測価格をそのまま価格欄に入れる', async () => {
    const user = userEvent.setup()
    const estimate: PriceEstimate = {
      predicted_price: 4200,
      low: 3500,
      high: 5000,
      currency: 'JPY',
      basis: [{ feature: 'カテゴリ', value: '家電', effect: 'up' }],
      model: { name: 'ridge', mae: 800, r2: 0.61, trained_rows: 12000 },
      available: true,
    }
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /ai/price': () => jsonResponse(200, estimate),
    })
    renderSell()

    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'AI に価格を聞く' }))

    expect(await screen.findByText('¥4,200')).toBeInTheDocument()
    expect(screen.getByText(/¥3,500 〜 ¥5,000/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'この価格を使う' }))
    expect(screen.getByLabelText(/^価格/)).toHaveValue('¥4,200')
  })

  it('価格モデルが未接続(available=false)なら「未接続」と出し、数字は出さない', async () => {
    const user = userEvent.setup()
    const estimate: PriceEstimate = {
      predicted_price: null,
      low: null,
      high: null,
      currency: 'JPY',
      basis: [],
      model: null,
      available: false,
    }
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /ai/price': () => jsonResponse(200, estimate),
    })
    renderSell()

    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'AI に価格を聞く' }))

    expect(await screen.findByText('未接続')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'この価格を使う' })).not.toBeInTheDocument()
  })
})

const ESTIMATE: PriceEstimate = {
  predicted_price: 4200,
  low: 3500,
  high: 5000,
  currency: 'JPY',
  basis: [],
  model: null,
  available: true,
}

describe('SellPage(AI 交渉の最低価格)', () => {
  it('最低価格を入れると min_price として送る', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /items': () => jsonResponse(201, { id: 'new1' }),
    })
    renderSell()

    await fillRequired(user)
    await user.type(screen.getByLabelText(/商品の説明/), '説明です')
    await user.type(screen.getByLabelText(/^価格/), '3000')
    await user.type(screen.getByLabelText(/AI 交渉の最低価格/), '2500')
    await user.click(screen.getByRole('button', { name: '出品する' }))

    expect(await screen.findByText('商品ページ')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /items')?.body).toMatchObject({ price: 3000, min_price: 2500 })
    expect(screen.queryByText(/買い手には見えません/)).not.toBeInTheDocument()
  })

  it('最低価格が価格より高いと、送らずにエラーを出す', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ 'GET /categories': () => jsonResponse(200, CATEGORIES) })
    renderSell()

    expect(await screen.findByText(/この金額は買い手には見えません/)).toBeInTheDocument()
    await fillRequired(user)
    await user.type(screen.getByLabelText(/商品の説明/), '説明です')
    await user.type(screen.getByLabelText(/^価格/), '3000')
    await user.type(screen.getByLabelText(/AI 交渉の最低価格/), '3500')
    await user.click(screen.getByRole('button', { name: '出品する' }))

    expect(await screen.findByText('最低価格は、価格以下にしてください')).toBeInTheDocument()
    expect(calls.some((c) => c.key === 'POST /items')).toBe(false)
  })

  it('価格を入力すると、AI の目安から最低価格の候補を 3 つ出し、押すと最低価格に入る(見込みの % は出さない)', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /ai/price': () => jsonResponse(200, ESTIMATE),
    })
    renderSell()

    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'AI に価格を聞く' }))
    // 価格がまだ無いうちは候補を出さず、入力をうながす
    expect(await screen.findByText('価格を入力すると、AI の目安から最低価格の候補を出します。')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '最低価格の候補' })).not.toBeInTheDocument()

    await user.type(screen.getByLabelText(/^価格/), '5000')
    const group = screen.getByRole('group', { name: '最低価格の候補' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      '低め ¥3,500',
      'ふつう ¥3,800',
      '高め ¥4,200',
    ])
    expect(within(group).queryByText(/%|人中/)).not.toBeInTheDocument()
    expect(within(group).getByText(/米国のフリマのデータで学習したモデルの予測です/)).toBeInTheDocument()

    await user.click(within(group).getByRole('button', { name: 'ふつう ¥3,800' }))
    expect(screen.getByLabelText(/AI 交渉の最低価格/)).toHaveValue('¥3,800')
    expect(within(group).getByRole('button', { name: 'ふつう ¥3,800' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('候補が価格を超えるときは価格に合わせ、そう書く(価格より高い最低価格は入れない)', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /ai/price': () => jsonResponse(200, ESTIMATE),
    })
    renderSell()

    await fillRequired(user)
    await user.type(screen.getByLabelText(/^価格/), '3000')
    await user.click(screen.getByRole('button', { name: 'AI に価格を聞く' }))

    const group = await screen.findByRole('group', { name: '最低価格の候補' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['低め・ふつう・高め ¥3,000'])
    expect(within(group).getByText('出品価格を超えるため、出品価格に合わせました(AI はこの最低価格を下回る金額では合意しません)')).toBeInTheDocument()
    await user.click(within(group).getByRole('button'))
    expect(screen.getByLabelText(/AI 交渉の最低価格/)).toHaveValue('¥3,000')
  })

  it('サーバーが invalid_min_price で断ったら、最低価格の欄にその理由を出す', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /items': () =>
        jsonResponse(422, { detail: { code: 'invalid_min_price', message: '最低価格は 1 円以上、価格以下にしてください' } }),
    })
    renderSell()

    await fillRequired(user)
    await user.type(screen.getByLabelText(/商品の説明/), '説明です')
    await user.type(screen.getByLabelText(/^価格/), '3000')
    await user.type(screen.getByLabelText(/AI 交渉の最低価格/), '2500')
    await user.click(screen.getByRole('button', { name: '出品する' }))

    expect(await screen.findByText('最低価格は 1 円以上、価格以下にしてください')).toBeInTheDocument()
    expect(screen.queryByText('商品ページ')).not.toBeInTheDocument()
  })
})

const PHOTO = new File(['big-photo-bytes'], 'IMG_0001.png', { type: 'image/png' })
const UPLOADED = { id: 'img1', url: 'https://api.example/images/img1', content_type: 'image/jpeg' }
const FROM_PHOTO: DescribeImageResponse = {
  title: 'ナイキ ランニングシューズ',
  category: '家電',
  condition: '目立った傷なし',
  brand: 'Nike',
  description: '写真から読み取った説明です。',
  source: 'gemini',
}

/** 写真の読み取り結果の知らせ(読み取り中の「入れています…」とは別の status) */
async function photoStatus() {
  const text = await screen.findByText(/写真から「|AI につながっていないため|写真からは、新しく/)
  const box = text.closest('[role="status"]')
  if (!(box instanceof HTMLElement)) throw new Error('status が見つからない')
  return box
}

async function choosePhoto(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('option', { name: '家電' })
  await user.upload(screen.getByLabelText('商品の写真'), PHOTO)
  return screen.findByRole('img', { name: '選んだ写真' })
}

describe('SellPage(写真)', () => {
  beforeEach(() => {
    downscaled.length = 0
  })

  it('写真を選ぶと、小さくしてから POST /images に送り、返ってきた URL を image_url として出品する', async () => {
    const user = userEvent.setup()
    const { calls, fetchMock } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /items': () => jsonResponse(201, { id: 'new1' }),
    })
    renderSell()

    const preview = await choosePhoto(user)
    expect(preview).toHaveAttribute('src', UPLOADED.url)

    // 元のファイルを縮小にかけ、送ったのは縮小したほう(multipart の file)
    expect(downscaled).toEqual([PHOTO])
    const upload = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/images'))
    const body = upload?.[1]?.body
    expect(body).toBeInstanceOf(FormData)
    const sent = (body as FormData).get('file') as File
    expect(sent.type).toBe('image/jpeg')
    expect(sent.size).toBe('small-jpeg'.length)
    // Content-Type は自分で書かない(boundary つきの値をブラウザに付けさせる)
    const headers = (upload?.[1]?.headers ?? {}) as Record<string, string>
    expect(headers['Content-Type']).toBeUndefined()

    await fillRequired(user)
    await user.type(screen.getByLabelText(/商品の説明/), '説明です')
    await user.type(screen.getByLabelText(/^価格/), '3000')
    await user.click(screen.getByRole('button', { name: '出品する' }))

    expect(await screen.findByText('商品ページ')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /items')?.body).toMatchObject({ image_url: UPLOADED.url })
  })

  it('「写真を外す」で写真なしに戻り、image_url を送らない', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /items': () => jsonResponse(201, { id: 'new1' }),
    })
    renderSell()

    await choosePhoto(user)
    await user.click(screen.getByRole('button', { name: '写真を外す' }))
    expect(screen.queryByRole('img', { name: '選んだ写真' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /写真を撮る・選ぶ/ })).toBeInTheDocument()

    await fillRequired(user)
    await user.type(screen.getByLabelText(/商品の説明/), '説明です')
    await user.type(screen.getByLabelText(/^価格/), '3000')
    await user.click(screen.getByRole('button', { name: '出品する' }))

    await screen.findByText('商品ページ')
    expect(calls.find((c) => c.key === 'POST /items')?.body).not.toHaveProperty('image_url')
  })

  it('サーバーが写真を断ったら(大きすぎる・種類が違う)、理由を出して写真なしのままにする', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(413, { detail: { code: 'image_too_large', message: '画像は 2MB までです' } }),
    })
    renderSell()

    await screen.findByRole('option', { name: '家電' })
    await user.upload(screen.getByLabelText('商品の写真'), PHOTO)

    expect(await screen.findByText('画像は 2MB までです')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: '選んだ写真' })).not.toBeInTheDocument()
  })

  it('画像ではないファイルは、送らずに断る', async () => {
    // accept に合わないファイルも渡せるようにする(ドラッグ&ドロップでは accept が効かないため)
    const user = userEvent.setup({ applyAccept: false })
    const { calls } = mockFetch({ 'GET /categories': () => jsonResponse(200, CATEGORIES) })
    renderSell()

    await screen.findByRole('option', { name: '家電' })
    await user.upload(screen.getByLabelText('商品の写真'), new File(['%PDF'], 'memo.pdf', { type: 'application/pdf' }))

    expect(await screen.findByText('JPEG・PNG・WebP の画像を選んでください')).toBeInTheDocument()
    expect(calls.some((c) => c.key === 'POST /images')).toBe(false)
  })

  it('写真を選ぶだけで AI が空の項目を埋め、入力済みの項目は「上書きする」を押すまで変えない。元にも戻せる', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/describe-image': () => jsonResponse(200, FROM_PHOTO),
    })
    renderSell()

    // 商品名だけ、先に自分で入れておく
    await screen.findByRole('option', { name: '家電' })
    await user.type(screen.getByLabelText(/商品名/), '自分で書いた名前')
    await choosePhoto(user)

    const status = await photoStatus()
    expect(calls.find((c) => c.key === 'POST /ai/describe-image')?.body).toEqual({ image_id: 'img1' })
    expect(within(status).getByText('Gemini が作成')).toBeInTheDocument()
    expect(within(status).getByText(/「カテゴリ・状態・ブランド・商品の説明」を入力しました/)).toBeInTheDocument()
    expect(within(status).getByText(/「商品名」は、すでに入力があるのでそのままにしています/)).toBeInTheDocument()

    expect(screen.getByLabelText(/商品名/)).toHaveValue('自分で書いた名前')
    expect(screen.getByLabelText(/カテゴリ/)).toHaveValue('家電')
    expect(screen.getByLabelText(/状態/)).toHaveValue('目立った傷なし')
    expect(screen.getByLabelText(/ブランド/)).toHaveValue('Nike')
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('写真から読み取った説明です。')

    await user.click(within(status).getByRole('button', { name: 'AI の案で上書きする' }))
    expect(screen.getByLabelText(/商品名/)).toHaveValue('ナイキ ランニングシューズ')
    expect(screen.queryByRole('button', { name: 'AI の案で上書きする' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '入力を元に戻す' }))
    expect(screen.getByLabelText(/商品名/)).toHaveValue('自分で書いた名前')
    expect(screen.getByLabelText(/カテゴリ/)).toHaveValue('')
    expect(screen.getByLabelText(/ブランド/)).toHaveValue('')
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('')
  })

  it('写真を選ぶだけで、AI の入力から価格の目安まで自動で出し、最低価格の候補まで進める', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/describe-image': () => jsonResponse(200, FROM_PHOTO),
      'POST /ai/price': () => jsonResponse(200, ESTIMATE),
    })
    renderSell()

    await choosePhoto(user)

    // 押さなくても、写真から入った内容で価格を聞いている
    await user.click(await screen.findByRole('button', { name: 'この価格を使う' }))
    expect(calls.find((c) => c.key === 'POST /ai/price')?.body).toMatchObject({
      title: 'ナイキ ランニングシューズ',
      category: '家電',
      condition: '目立った傷なし',
    })
    expect(screen.getByLabelText(/^価格/)).toHaveValue('¥4,200')
    const group = screen.getByRole('group', { name: '最低価格の候補' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      '低め ¥3,500',
      'ふつう ¥3,800',
      '高め ¥4,200',
    ])
  })

  it('写真を続けて変えたら、前の写真の読み取りが遅れて返っても使わない(新しい写真の結果と混ぜない)', async () => {
    const user = userEvent.setup()
    let releaseFirst: (r: Response) => void = () => {}
    let uploads = 0
    let reads = 0
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => {
        uploads += 1
        return jsonResponse(201, { ...UPLOADED, id: `img${uploads}`, url: `https://api.example/images/img${uploads}` })
      },
      'POST /ai/describe-image': () => {
        reads += 1
        if (reads === 1) return new Promise<Response>((resolve) => (releaseFirst = resolve)) as unknown as Response
        return jsonResponse(200, { title: '2 枚目の品', category: null, condition: null, brand: null, description: null, source: 'gemini' })
      },
    })
    renderSell()

    await choosePhoto(user)
    await user.upload(screen.getByLabelText('商品の写真'), PHOTO)
    expect(await screen.findByText(/写真から「商品名」を入力しました/)).toBeInTheDocument()
    releaseFirst(jsonResponse(200, FROM_PHOTO))
    await new Promise((r) => setTimeout(r, 50))

    expect(screen.getByLabelText(/商品名/)).toHaveValue('2 枚目の品')
    expect(screen.getByLabelText(/ブランド/)).toHaveValue('')
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('')
  })

  it('商品名・カテゴリ・状態をもう入れてあっても、写真を選べば価格の目安を出す', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/describe-image': () => jsonResponse(200, FROM_PHOTO),
      'POST /ai/price': () => jsonResponse(200, ESTIMATE),
    })
    renderSell()
    await screen.findByRole('option', { name: '家電' })
    await user.type(screen.getByLabelText(/商品名/), 'ナイキ ランニングシューズ')
    await user.selectOptions(screen.getByLabelText(/カテゴリ/), '家電')
    await user.selectOptions(screen.getByLabelText(/状態/), '目立った傷なし')
    await choosePhoto(user)

    expect(await screen.findByRole('button', { name: 'この価格を使う' })).toBeInTheDocument()
    expect(calls.filter((c) => c.key === 'POST /ai/price')).toHaveLength(1)
  })

  it('値が null の項目や、選択肢に無いカテゴリは入れない', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/describe-image': () =>
        jsonResponse(200, { ...FROM_PHOTO, category: 'Unknown Category', condition: null, brand: null }),
    })
    renderSell()

    await choosePhoto(user)

    expect(await screen.findByText(/「商品名・商品の説明」を入力しました/)).toBeInTheDocument()
    expect(screen.getByLabelText(/カテゴリ/)).toHaveValue('')
    expect(screen.getByLabelText(/状態/)).toHaveValue('')
    expect(screen.getByLabelText(/ブランド/)).toHaveValue('')
  })

  it('AI が未接続(fallback)のときは、そう伝えて何も入力しない', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/describe-image': () =>
        jsonResponse(200, { title: null, category: null, condition: null, brand: null, description: null, source: 'fallback' }),
    })
    renderSell()

    await screen.findByRole('option', { name: '家電' })
    await user.type(screen.getByLabelText(/商品名/), '自分で書いた名前')
    await choosePhoto(user)

    const status = await photoStatus()
    expect(within(status).getByText('AI 未接続(定型文)')).toBeInTheDocument()
    expect(within(status).getByText(/AI につながっていないため、写真からは入力できませんでした/)).toBeInTheDocument()
    expect(within(status).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/商品名/)).toHaveValue('自分で書いた名前')
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('')
  })
})

// 試験用(作業者が書いた)AI インタビューの返事
const STORY_FALLBACK = {
  sentences: [{ text: '入手のきっかけ:先輩から譲ってもらった', from: ['why'] }],
  story: '・入手のきっかけ:先輩から譲ってもらった',
  follow_up: null,
  dropped: 0,
  excluded_money: false,
  excluded_contact: false,
  source: 'fallback',
}

describe('SellPage(AI インタビュー)', () => {
  it('Esc では閉じず、閉じて開き直しても答えは残る', async () => {
    const user = userEvent.setup()
    mockFetch({ 'GET /categories': () => jsonResponse(200, CATEGORIES) })
    renderSell()

    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'インタビューに答えて説明を深める' }))
    let dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('入手のきっかけ'), '先輩から譲ってもらった')
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'キャンセル' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'インタビューに答えて説明を深める' }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('入手のきっかけ')).toHaveValue('先輩から譲ってもらった')
  })

  it('「インタビューの文を外す」は入れたかたまりだけを外し、あとで書き足した分は残す', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /ai/story': () => jsonResponse(200, STORY_FALLBACK),
    })
    renderSell()

    await fillRequired(user)
    await user.type(screen.getByLabelText(/商品の説明/), '自分で書いた説明')
    await user.click(screen.getByRole('button', { name: 'インタビューに答えて説明を深める' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('入手のきっかけ'), '先輩から譲ってもらった')
    await user.click(within(dialog).getByRole('button', { name: '答えから文にする' }))
    await within(dialog).findByTestId('story-preview')
    await user.click(within(dialog).getByRole('button', { name: '説明文に入れる' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.type(screen.getByLabelText(/商品の説明/), '\n箱あり')
    await user.click(screen.getByRole('button', { name: 'インタビューの文を外す(元に戻す)' }))
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('自分で書いた説明\n箱あり')
  })

  it('商品名が空なら、商品名の欄にエラーを出してインタビューを開かない', async () => {
    const user = userEvent.setup()
    mockFetch({ 'GET /categories': () => jsonResponse(200, CATEGORIES) })
    renderSell()

    await screen.findByRole('option', { name: '家電' })
    await user.click(screen.getByRole('button', { name: 'インタビューに答えて説明を深める' }))
    expect(await screen.findByText('商品名を入力してください')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('承認するまで説明欄は変わらず、承認すると末尾に【出品者に聞きました】を足す。元にも戻せる。最低価格は送らない', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /ai/story': () => jsonResponse(200, STORY_FALLBACK),
    })
    renderSell()

    await fillRequired(user)
    await user.type(screen.getByLabelText(/商品の説明/), '自分で書いた説明')
    await user.type(screen.getByLabelText(/^価格/), '3000')
    await user.type(screen.getByLabelText(/AI 交渉の最低価格/), '2500')

    // 一度目はキャンセル:説明欄は何も変わらない
    await user.click(screen.getByRole('button', { name: 'インタビューに答えて説明を深める' }))
    let dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('入手のきっかけ'), '先輩から譲ってもらった')
    await user.click(within(dialog).getByRole('button', { name: '答えから文にする' }))
    await within(dialog).findByTestId('story-preview')
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('自分で書いた説明')
    await user.click(within(dialog).getByRole('button', { name: 'キャンセル' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('自分で書いた説明')

    // 二度目は承認する
    await user.click(screen.getByRole('button', { name: 'インタビューに答えて説明を深める' }))
    dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('入手のきっかけ'), '先輩から譲ってもらった')
    await user.click(within(dialog).getByRole('button', { name: '答えから文にする' }))
    await within(dialog).findByTestId('story-preview')
    await user.click(within(dialog).getByRole('button', { name: '説明文に入れる' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue(
      '自分で書いた説明\n\n【出品者に聞きました】\n・入手のきっかけ:先輩から譲ってもらった',
    )
    for (const call of calls.filter((c) => c.key === 'POST /ai/story')) {
      expect(call.body).not.toHaveProperty('min_price')
      expect(JSON.stringify(call.body)).not.toContain('2500')
    }

    await user.click(screen.getByRole('button', { name: 'インタビューの文を外す(元に戻す)' }))
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('自分で書いた説明')
    expect(screen.queryByRole('button', { name: 'インタビューの文を外す(元に戻す)' })).not.toBeInTheDocument()
  })
})

// 試験用(作業者が書いた)まとめ査定の返事。カテゴリ・状態はこのテストの選択肢(CATEGORIES)の値を使う
const APPRAISAL = {
  available: true,
  source: 'gemini',
  reason: null,
  items: [
    {
      index: 1,
      title: 'ゲーム機',
      title_en: 'game console',
      category: '家電',
      condition: '新品',
      brand: 'Nintendo',
      box: [100, 100, 500, 500],
      estimate: { ...ESTIMATE, predicted_price: 6800, low: 4500, high: 9000 },
    },
    {
      index: 2,
      title: '攻略本',
      title_en: 'guide book',
      category: '本',
      condition: '目立った傷なし',
      brand: null,
      box: [500, 500, 900, 900],
      estimate: { ...ESTIMATE, predicted_price: 1200, low: 800, high: 1500 },
    },
  ],
  excluded_count: 0,
  bundle: {
    count: 2,
    sum: 8000,
    discount_rate: 0.05,
    price: 7600,
    discount: 400,
    rule_text: 'セット価格 = 単品の目安の合計 ×(1 − 割引率)。',
    mixed_warning: true,
    mixed_note: '値段の差が大きい品が混ざっています。高い品は単品で出すほうがよい場合があります。',
  },
  bundle_note: null,
  data_note: '目安は、米国メルカリの 2023 年 5 月の取引で学習した独自の価格予測モデルの値を、1 ドル = 150 円で換算したものです。日本の相場ではありません。',
}

describe('SellPage(写真でまとめて査定)', () => {
  // 入口は VITE_BUNDLE_APPRAISAL=true のときだけ出す。このまとまりのテストでは出す
  beforeEach(() => {
    vi.stubEnv('VITE_BUNDLE_APPRAISAL', 'true')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('VITE_BUNDLE_APPRAISAL が true でなければ、写真があっても入口を出さない', async () => {
    vi.stubEnv('VITE_BUNDLE_APPRAISAL', '')
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
    })
    renderSell()

    await choosePhoto(user)
    expect(screen.getByRole('button', { name: '写真からもう一度入力する' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '写真 1 枚でまとめて査定' })).not.toBeInTheDocument()
  })

  it('セット価格が無い(目安の無い品が混ざる)ときは、「規則で出した案」とは言わず、価格の欄も変えない', async () => {
    const user = userEvent.setup()
    const show = vi.spyOn(notifications, 'show')
    const items = [APPRAISAL.items[0], { ...APPRAISAL.items[1], estimate: { ...ESTIMATE, available: false, predicted_price: null, low: null, high: null } }]
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/appraise-photo': () =>
        jsonResponse(200, { ...APPRAISAL, items, bundle: null, bundle_note: '目安が出ない品があるため、セット価格は出していません' }),
    })
    renderSell()

    await choosePhoto(user)
    await user.type(screen.getByLabelText(/^価格/), '5000')
    await user.click(screen.getByRole('button', { name: '写真 1 枚でまとめて査定' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('button', { name: 'セットで出品フォームに入れる' }))

    await waitFor(() => expect(show).toHaveBeenCalled())
    const messages = show.mock.calls.map(([n]) => String(n.message))
    expect(messages).toContain('セット価格は出ていません。価格はご自分で決めてください')
    expect(messages.join()).not.toContain('規則で出した案')
    expect(screen.getByLabelText(/^価格/)).toHaveValue('¥5,000')
  })

  it('窓を閉じて開き直しても、査定の結果は残り、もう一度は呼ばない', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/appraise-photo': () => jsonResponse(200, APPRAISAL),
    })
    renderSell()

    await choosePhoto(user)
    await user.click(screen.getByRole('button', { name: '写真 1 枚でまとめて査定' }))
    let dialog = await screen.findByRole('dialog')
    await within(dialog).findByText('ゲーム機')
    // Esc では閉じない
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(within(dialog).getAllByRole('button', { name: '閉じる' })[0])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '写真 1 枚でまとめて査定' }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('ゲーム機')).toBeInTheDocument()
    expect(calls.filter((c) => c.key === 'POST /ai/appraise-photo')).toHaveLength(1)
  })

  it('写真が無いときは入口を出さない', async () => {
    mockFetch({ 'GET /categories': () => jsonResponse(200, CATEGORIES) })
    renderSell()

    await screen.findByRole('option', { name: '家電' })
    expect(screen.queryByRole('button', { name: '写真 1 枚でまとめて査定' })).not.toBeInTheDocument()
  })

  it('「セットで出品フォームに入れる」で題名・説明・価格が入り、最低価格の欄は空のまま。元にも戻せる', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/appraise-photo': () => jsonResponse(200, APPRAISAL),
    })
    renderSell()

    await choosePhoto(user)
    await user.type(screen.getByLabelText(/商品名/), '自分で書いた名前')
    await user.type(screen.getByLabelText(/ブランド/), 'Sony')
    await user.click(screen.getByRole('button', { name: '写真 1 枚でまとめて査定' }))

    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('ゲーム機')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /ai/appraise-photo')?.body).toEqual({ image_id: 'img1' })
    // 押すまでフォームは何も変わらない
    expect(screen.getByLabelText(/商品名/)).toHaveValue('自分で書いた名前')

    await user.click(within(dialog).getByRole('button', { name: 'セットで出品フォームに入れる' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    expect(screen.getByLabelText(/商品名/)).toHaveValue('まとめ売り2点:ゲーム機・攻略本')
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue(
      '1. ゲーム機(状態:新品)\n2. 攻略本(状態:目立った傷なし)\n\n写真から読み取った内容です。状態・付属品は実物を確かめて直してください。',
    )
    // カテゴリは同数なので番号の小さい品のもの、状態は並びでいちばん右(悪い)もの
    expect(screen.getByLabelText(/カテゴリ/)).toHaveValue('家電')
    expect(screen.getByLabelText(/状態/)).toHaveValue('目立った傷なし')
    expect(screen.getByLabelText(/ブランド/)).toHaveValue('')
    expect(screen.getByLabelText(/^価格/)).toHaveValue('¥7,600')
    expect(screen.getByLabelText(/AI 交渉の最低価格/)).toHaveValue('')

    await user.click(screen.getByRole('button', { name: '査定の内容を外す(元に戻す)' }))
    expect(screen.getByLabelText(/商品名/)).toHaveValue('自分で書いた名前')
    expect(screen.getByLabelText(/ブランド/)).toHaveValue('Sony')
    expect(screen.getByLabelText(/商品の説明/)).toHaveValue('')
    expect(screen.getByLabelText(/カテゴリ/)).toHaveValue('')
    expect(screen.getByLabelText(/^価格/)).toHaveValue('')
    expect(screen.queryByRole('button', { name: '査定の内容を外す(元に戻す)' })).not.toBeInTheDocument()
  })

  it('「この品だけ入れる」で、その品の名前・カテゴリ・状態・ブランド・目安の価格を入れる', async () => {
    const user = userEvent.setup()
    mockFetch({
      'GET /categories': () => jsonResponse(200, CATEGORIES),
      'POST /images': () => jsonResponse(201, UPLOADED),
      'POST /ai/appraise-photo': () => jsonResponse(200, APPRAISAL),
    })
    renderSell()

    await choosePhoto(user)
    await user.click(screen.getByRole('button', { name: '写真 1 枚でまとめて査定' }))
    const dialog = await screen.findByRole('dialog')
    await user.click((await within(dialog).findAllByRole('button', { name: 'この品だけ入れる' }))[0])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    expect(screen.getByLabelText(/商品名/)).toHaveValue('ゲーム機')
    expect(screen.getByLabelText(/カテゴリ/)).toHaveValue('家電')
    expect(screen.getByLabelText(/状態/)).toHaveValue('新品')
    expect(screen.getByLabelText(/ブランド/)).toHaveValue('Nintendo')
    expect(screen.getByLabelText(/^価格/)).toHaveValue('¥6,800')
    expect(screen.getByLabelText(/AI 交渉の最低価格/)).toHaveValue('')
  })
})
