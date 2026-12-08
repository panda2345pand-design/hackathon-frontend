import { render, screen } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { describe, expect, it } from 'vitest'
import { BuyerGainBar } from './BuyerGainBar'

function renderBar(agreed: number, max: number, list: number) {
  return render(
    <MantineProvider>
      <BuyerGainBar agreed={agreed} max={max} list={list} />
    </MantineProvider>,
  )
}

describe('BuyerGainBar(買い手の得の数直線)', () => {
  it('合意額 < 上限 < 出品価格 のとき、3 つの印と「あなたの得」を出す', () => {
    renderBar(3900, 4000, 5000)

    expect(screen.getByRole('group', { name: 'あなたの得 ¥100(あなたの上限 ¥4,000 − 合意額 ¥3,900)' })).toBeInTheDocument()
    expect(screen.getByText('合意額')).toBeInTheDocument()
    expect(screen.getByText('あなたの上限')).toBeInTheDocument()
    expect(screen.getByText('出品価格')).toBeInTheDocument()
    expect(screen.getByText('¥3,900')).toBeInTheDocument()
    expect(screen.getByText('¥4,000')).toBeInTheDocument()
    expect(screen.getByText('¥5,000')).toBeInTheDocument()
    expect(screen.getByText('¥100')).toBeInTheDocument()
    // 棒は 2 つの区間:あなたの得(上限 − 合意額)と、上限と出品価格の差
    expect(screen.getByRole('progressbar', { name: 'あなたの得 ¥100' })).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'あなたの上限と出品価格の差 ¥1,000' })).toBeInTheDocument()
    // 売り手の最低価格は出さない
    expect(screen.queryByText(/最低価格/)).not.toBeInTheDocument()
  })

  it('得が小さくても大きくても、区間の幅は 10〜90% に収める(印が端に重ならないように)', () => {
    const { unmount } = renderBar(9900, 10000, 100000)
    expect(screen.getByRole('progressbar', { name: 'あなたの得 ¥100' })).toHaveStyle({ '--progress-section-size': '10%' })
    unmount()
    renderBar(1000, 9900, 10000)
    expect(screen.getByRole('progressbar', { name: 'あなたの得 ¥8,900' })).toHaveStyle({ '--progress-section-size': '90%' })
  })

  it.each([
    ['合意額が上限ちょうど(得が 0 円)', 4000, 4000, 5000],
    ['上限が出品価格と同じ(出品価格で合意)', 5000, 5000, 5000],
    ['上限が出品価格より高い(出品価格で合意)', 5000, 9000, 5000],
  ])('%s のときは出さない', (_name, agreed, max, list) => {
    const { container } = renderBar(agreed, max, list)
    expect(container.querySelector('[role="group"]')).toBeNull()
    expect(screen.queryByText('あなたの上限')).not.toBeInTheDocument()
  })
})
