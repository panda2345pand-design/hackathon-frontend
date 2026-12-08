import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MantineProvider } from '@mantine/core'
import { describe, expect, it } from 'vitest'
import type { NegotiationAiInputs as AiInputs } from '../types'
import { NegotiationAiInputs } from './NegotiationAiInputs'

// 項目の名前は、サーバーが返したものをそのまま出す。画面に決め打ちで書いていないことを確かめるため、わざと本番と違う名前にする
const INPUTS: AiInputs = { given: ['商品名', 'テスト用の渡す項目'], withheld: ['売り手の最低価格', 'テスト用の渡さない項目'] }

function renderInputs(props: { inputs?: AiInputs | null; preview?: boolean }) {
  return render(
    <MantineProvider>
      <NegotiationAiInputs {...props} />
    </MantineProvider>,
  )
}

describe('NegotiationAiInputs(Gemini に渡すもの・渡さないもの)', () => {
  it('サーバーが返した項目の名前を、渡すもの・渡さないものの 2 列でそのまま出す', async () => {
    renderInputs({ inputs: INPUTS })

    await userEvent.setup().click(screen.getByRole('button', { name: 'Gemini に渡すもの・渡さないもの' }))

    // 折りたたみは、開く動きが終わってから読める
    const given = await screen.findByRole('list', { name: '渡すもの' })
    expect(within(given).getAllByRole('listitem').map((li) => li.textContent)).toEqual(INPUTS.given)
    const withheld = screen.getByRole('list', { name: '渡さないもの' })
    expect(within(withheld).getAllByRole('listitem').map((li) => li.textContent)).toEqual(INPUTS.withheld)
    expect(screen.getByText(/上限と最低価格を使うのは、金額を決める規則だけです/)).toBeInTheDocument()
    // 言い過ぎない:言えるのは「限度額としては渡していない」まで。提示額や進み方から推測されることがある、も同じ場所に書く
    expect(
      screen.getByText(
        '上限と最低価格は、「限度額」としては Gemini に渡していません。ただし、提示額や交渉の進み方から推測されることはあります(合意額が、限度額と同じ金額になることもあります)。',
      ),
    ).toBeInTheDocument()
    // 「知らない」「聞き出されても答えられない」とは書かない(Gemini は提示額と「動けない」の印を受け取るので、推測できる可能性がある)
    expect(screen.queryByText(/知りません|答えられません|聞き出/)).not.toBeInTheDocument()
    expect(screen.queryByText(/この試し台は/)).not.toBeInTheDocument()
  })

  it('試し台では、Gemini を使っていないことと、実際の交渉の話であることを書く', async () => {
    renderInputs({ inputs: INPUTS, preview: true })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Gemini に渡すもの・渡さないもの' }))
    await screen.findByRole('list', { name: '渡すもの' })
    expect(screen.getByText(/この試し台は Gemini を使わず、定型文で流します。実際の交渉でも、/)).toBeInTheDocument()
  })

  it.each([
    ['項目が無い(古いバックエンド)', undefined],
    ['null', null],
    ['渡す項目が空', { given: [], withheld: ['買い手の上限'] }],
    ['形が違う', { given: 'x' } as unknown as AiInputs],
  ])('%s ときは、何も出さない(決め打ちの一覧で埋めない)', (_name, inputs) => {
    const { container } = renderInputs({ inputs })
    expect(container.querySelector('button')).toBeNull()
    expect(screen.queryByText(/渡すもの/)).not.toBeInTheDocument()
  })

  it('同じ画面に 2 つ並んでも、見出しの id が重ならない(出品者の記録の一覧)', () => {
    const { container } = render(
      <MantineProvider>
        <NegotiationAiInputs inputs={INPUTS} />
        <NegotiationAiInputs inputs={INPUTS} />
      </MantineProvider>,
    )
    const ids = [...container.querySelectorAll('[id]')].map((el) => el.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
