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

  /** 緑の区間の幅(%)と、上限の印(▲)の位置(%)を読む */
  function drawn(gainLabel: string) {
    const section = screen.getByRole('progressbar', { name: gainLabel })
    const mark = screen.getByText('▲')
    return {
      width: Number.parseFloat(section.style.getPropertyValue('--progress-section-size')),
      mark: Number.parseFloat(mark.style.left),
    }
  }

  it.each([
    // [名前, 合意額, 上限, 出品価格, 得, 本当の比率(%)]
    ['ふつうの例', 5700, 6000, 6500, 300, 37.5],
    ['得がごくわずか(レビューの例:本当は約 0.1%。10% に広げない)', 9900, 10000, 100000, 100, (100 / 90100) * 100],
    ['得がごくわずか(ちょうど 0.1%)', 9000, 9010, 19000, 10, 0.1],
    ['上限が出品価格に近い(本当は 99.9%。90% に縮めない)', 9000, 18990, 19000, 9990, 99.9],
    ['上限が出品価格のすぐ下(1 円差)', 1000, 9999, 10000, 8999, (8999 / 9000) * 100],
  ])('緑の区間の幅と上限の印の位置は、本当の比率で描く:%s', (_name, agreed, max, list, gain, percent) => {
    renderBar(agreed, max, list)

    const { width, mark } = drawn(`あなたの得 ¥${gain.toLocaleString('ja-JP')}`)
    // 画面の値は有効 6 桁に丸まるので、小数 3 桁まで比べる(10% や 90% に切り詰めていれば、大きく外れる)
    expect(width).toBeCloseTo(percent, 3)
    expect(mark).toBeCloseTo(percent, 3)
    // 灰色の区間は残り。2 つを足すと 100%
    const rest = screen.getByRole('progressbar', { name: `あなたの上限と出品価格の差 ¥${(list - max).toLocaleString('ja-JP')}` })
    expect(Number.parseFloat(rest.style.getPropertyValue('--progress-section-size'))).toBeCloseTo(100 - percent, 3)
    // 得の金額は、区間の幅に関係なく、数字で出ている
    expect(screen.getByText(`¥${gain.toLocaleString('ja-JP')}`)).toBeInTheDocument()
    expect(screen.getByRole('group', { name: new RegExp(`^あなたの得 ¥${gain.toLocaleString('ja-JP')}`) })).toBeInTheDocument()
  })

  it('緑の区間が細くて見えにくいとき(3% 未満)だけ、そのことを文で断る', () => {
    const note = /棒の緑の区間は細くなっています/
    const { unmount } = renderBar(9900, 10000, 100000) // 約 0.1%
    expect(screen.getByText(note)).toBeInTheDocument()
    expect(screen.getByText('¥100')).toBeInTheDocument()
    unmount()
    renderBar(5700, 6000, 6500) // 37.5%
    expect(screen.queryByText(note)).not.toBeInTheDocument()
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
