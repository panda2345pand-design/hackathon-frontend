import { describe, expect, it } from 'vitest'
import { byteCapacity, encodeQr, qrSvg } from './qrSvg'

const URL_SAMPLE = 'https://hackathon-frontend-smoky-xi.vercel.app/live/123456'

/**
 * 参照の答え。Python の QR ライブラリ segno 1.6.6 で、同じ URL・L・バイトモード・マスク 2 を作った白黒(1 = 黒)。
 * segno はデータがちょうど符号語の境目で終わると 0 のバイトを 1 つ余計に足すため、
 * そこだけ規格どおり(余計に足さない)に直して作った。2026-12-12 に 3 種の URL × 8 マスク(型番 1・4・7)で全部一致を確かめた。
 */
const REFERENCE_MASK2 = [
  '111111100100000110111111001111111',
  '100000101101100000100000001000001',
  '101110100111001010011110001011101',
  '101110101101000001010011101011101',
  '101110100010111100010001101011101',
  '100000101010011100100110101000001',
  '111111101010101010101010101111111',
  '000000000000110010101110000000000',
  '111110111110101111010010110101010',
  '000110010100000000011001001000111',
  '001110100101100110101010111101010',
  '000011011111001110101111011110100',
  '001010110101000111100011110111000',
  '000110010010111001111001001000011',
  '001101100000011101001000011100010',
  '100011001100110110010110001000100',
  '100010101010101111000010100010010',
  '100000010010000001111011001001011',
  '101110101001100110000100111001010',
  '110001011101001000110110010100100',
  '010000111111000111001000010110010',
  '111010011100111001111001001001011',
  '100101100010011100101110110011010',
  '101101000100110000001111001111100',
  '100010101010101111000011111110001',
  '000000001000000000011010100010001',
  '111111101101100111000101101010110',
  '100000100111001100111101100011101',
  '101110101101000111001010111110001',
  '101110101100111000111001010110111',
  '101110101110011110000101011001100',
  '100000101110110010011110000011100',
  '111111101010101001110001101100010',
]

const rowsOf = (m: boolean[][]) => m.map((row) => row.map((on) => (on ? '1' : '0')).join(''))

/** 左上が (x, y) の 7×7 に、位置検出パターン(外枠黒・白・中 3×3 黒)があるか */
function hasFinder(m: boolean[][], x0: number, y0: number): boolean {
  for (let dy = 0; dy < 7; dy++) {
    for (let dx = 0; dx < 7; dx++) {
      const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3))
      if (m[y0 + dy][x0 + dx] !== (ring !== 2)) return false
    }
  }
  return true
}

describe('qrSvg(外部ライブラリなしの QR コード)', () => {
  it('参加用 URL は型番 4(33×33)になり、3 隅に 7×7 の位置検出パターンがある', () => {
    const qr = encodeQr(URL_SAMPLE)
    expect(qr.version).toBe(4)
    expect(qr.size).toBe(33)
    expect(qr.modules).toHaveLength(33)
    expect(hasFinder(qr.modules, 0, 0)).toBe(true)
    expect(hasFinder(qr.modules, 33 - 7, 0)).toBe(true)
    expect(hasFinder(qr.modules, 0, 33 - 7)).toBe(true)
    // 右下には無い
    expect(hasFinder(qr.modules, 33 - 7, 33 - 7)).toBe(false)
  })

  it('タイミングパターン(6 行目と 6 列目の 8〜24)が黒白交互', () => {
    const { modules, size } = encodeQr(URL_SAMPLE)
    for (let i = 8; i < size - 8; i++) {
      expect(modules[6][i]).toBe(i % 2 === 0)
      expect(modules[i][6]).toBe(i % 2 === 0)
    }
    // 常に黒のモジュール
    expect(modules[size - 8][8]).toBe(true)
  })

  it('参照の実装(segno)と 1 モジュールも違わない', () => {
    expect(rowsOf(encodeQr(URL_SAMPLE, { mask: 2 }).modules)).toEqual(REFERENCE_MASK2)
  })

  it('同じ入力なら毎回同じ結果になる', () => {
    expect(qrSvg(URL_SAMPLE)).toBe(qrSvg(URL_SAMPLE))
    expect(encodeQr(URL_SAMPLE).mask).toBe(encodeQr(URL_SAMPLE).mask)
  })

  it('長さで型番が上がり、型番 7 には右上・左下に型番情報が入る。入りきらなければ例外', () => {
    expect(byteCapacity(1)).toBe(17)
    expect(byteCapacity(6)).toBe(134)
    expect(byteCapacity(7)).toBe(154)
    expect(encodeQr('a'.repeat(17)).version).toBe(1)
    expect(encodeQr('a'.repeat(18)).version).toBe(2)
    const v7 = encodeQr('a'.repeat(140))
    expect(v7.version).toBe(7)
    expect(v7.size).toBe(45)
    // 型番 7 の型番情報 0x07C94 の 0 ビット目(0)と 2 ビット目(1)
    expect(v7.modules[0][45 - 11]).toBe(false)
    expect(v7.modules[45 - 11][0]).toBe(false)
    expect(v7.modules[0][45 - 9]).toBe(true)
    expect(() => encodeQr('a'.repeat(155))).toThrow(/入りきりません/)
  })

  it('SVG は 4 モジュールの余白つきで、黒い部分を 1 本の path にまとめる', () => {
    const svg = qrSvg(URL_SAMPLE, { dark: '#091915' })
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('viewBox="0 0 41 41"')
    expect(svg.match(/<path /g)).toHaveLength(1)
    expect(svg).toContain('fill="#091915"')
  })
})
