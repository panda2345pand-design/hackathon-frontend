/**
 * 外部ライブラリなしの QR コード生成(バイトモード・誤り訂正レベル L・型番 1〜7)。
 * 会場の大画面に参加用 URL を出すためだけのもの。URL は最大 154 バイトまで(型番 7 の L の容量)。
 * 手順は QR コードの規格(JIS X 0510)どおり:データを符号語にする → リード・ソロモンで誤り訂正を足す →
 * 決まった模様(位置検出・タイミング・位置合わせ)を描く → データをジグザグに置く → 8 種のマスクから一番読みやすいものを選ぶ。
 */

/** 型番ごとの L の表:[総符号語数, 1ブロックの誤り訂正符号語数, ブロック数] */
const VERSION_TABLE_L: Record<number, [number, number, number]> = {
  1: [26, 7, 1],
  2: [44, 10, 1],
  3: [70, 15, 1],
  4: [100, 20, 1],
  5: [134, 26, 1],
  6: [172, 18, 2],
  7: [196, 20, 2],
}

/** 位置合わせパターンの中心の座標 */
const ALIGNMENT_POSITIONS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
}

export const QR_MAX_VERSION = 7

/** 型番ごとに入るバイト数(バイトモード・L) */
export function byteCapacity(version: number): number {
  const [total, ecc, blocks] = VERSION_TABLE_L[version]
  const dataCodewords = total - ecc * blocks
  // 4ビットのモード指示子 + 8ビットの文字数指示子(型番 1〜9)を引く
  return Math.floor((dataCodewords * 8 - 12) / 8)
}

// ---- GF(256) とリード・ソロモン ----

function gfMultiply(x: number, y: number): number {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z & 0xff
}

function reedSolomonDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < result.length) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

function reedSolomonRemainder(data: number[], divisor: number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0)
  for (const b of data) {
    const factor = b ^ (result.shift() as number)
    result.push(0)
    divisor.forEach((coef, i) => {
      result[i] ^= gfMultiply(coef, factor)
    })
  }
  return result
}

// ---- データの符号語 ----

function utf8Bytes(text: string): number[] {
  return Array.from(new TextEncoder().encode(text))
}

function encodeDataCodewords(bytes: number[], version: number): number[] {
  const [total, ecc, blocks] = VERSION_TABLE_L[version]
  const capacityBits = (total - ecc * blocks) * 8
  const bits: number[] = []
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  push(0b0100, 4) // バイトモード
  push(bytes.length, 8)
  for (const b of bytes) push(b, 8)
  push(0, Math.min(4, capacityBits - bits.length)) // 終端
  push(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) push(pad, 8)
  const codewords: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    codewords.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0))
  }
  return codewords
}

function addEccAndInterleave(data: number[], version: number): number[] {
  const [total, eccLen, numBlocks] = VERSION_TABLE_L[version]
  // L の型番 1〜7 は、どのブロックも同じ長さ
  const dataPerBlock = total / numBlocks - eccLen
  const divisor = reedSolomonDivisor(eccLen)
  const blocks: number[][] = []
  for (let i = 0; i < numBlocks; i++) {
    const dat = data.slice(i * dataPerBlock, (i + 1) * dataPerBlock)
    blocks.push([...dat, ...reedSolomonRemainder(dat, divisor)])
  }
  const result: number[] = []
  for (let i = 0; i < blocks[0].length; i++) {
    for (const block of blocks) result.push(block[i])
  }
  return result
}

// ---- 模様を描く ----

class Grid {
  readonly version: number
  readonly size: number
  readonly modules: boolean[][]
  readonly isFunction: boolean[][]

  constructor(version: number) {
    this.version = version
    this.size = version * 4 + 17
    this.modules = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false))
    this.isFunction = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false))
  }

  setFunction(x: number, y: number, dark: boolean): void {
    this.modules[y][x] = dark
    this.isFunction[y][x] = true
  }
}

function drawFinder(grid: Grid, cx: number, cy: number): void {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx
      const y = cy + dy
      if (x < 0 || y < 0 || x >= grid.size || y >= grid.size) continue
      const dist = Math.max(Math.abs(dx), Math.abs(dy))
      grid.setFunction(x, y, dist !== 2 && dist !== 4)
    }
  }
}

function drawAlignment(grid: Grid, cx: number, cy: number): void {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      grid.setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }
  }
}

function formatBits(mask: number): number {
  const data = (0b01 << 3) | mask // L = 01
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | rem) ^ 0x5412
}

function drawFormatBits(grid: Grid, mask: number): void {
  const bits = formatBits(mask)
  const bit = (i: number) => ((bits >>> i) & 1) === 1
  const n = grid.size
  for (let i = 0; i <= 5; i++) grid.setFunction(8, i, bit(i))
  grid.setFunction(8, 7, bit(6))
  grid.setFunction(8, 8, bit(7))
  grid.setFunction(7, 8, bit(8))
  for (let i = 9; i < 15; i++) grid.setFunction(14 - i, 8, bit(i))
  for (let i = 0; i < 8; i++) grid.setFunction(n - 1 - i, 8, bit(i))
  for (let i = 8; i < 15; i++) grid.setFunction(8, n - 15 + i, bit(i))
  grid.setFunction(8, n - 8, true) // 常に黒のモジュール
}

function drawVersionBits(grid: Grid): void {
  if (grid.version < 7) return
  let rem = grid.version
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  const bits = (grid.version << 12) | rem
  for (let i = 0; i < 18; i++) {
    const dark = ((bits >>> i) & 1) === 1
    const a = grid.size - 11 + (i % 3)
    const b = Math.floor(i / 3)
    grid.setFunction(a, b, dark)
    grid.setFunction(b, a, dark)
  }
}

function drawFunctionPatterns(grid: Grid): void {
  const n = grid.size
  for (let i = 0; i < n; i++) {
    grid.setFunction(6, i, i % 2 === 0)
    grid.setFunction(i, 6, i % 2 === 0)
  }
  drawFinder(grid, 3, 3)
  drawFinder(grid, n - 4, 3)
  drawFinder(grid, 3, n - 4)
  const pos = ALIGNMENT_POSITIONS[grid.version]
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      const corner = (i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)
      if (!corner) drawAlignment(grid, pos[i], pos[j])
    }
  }
  drawFormatBits(grid, 0) // 場所を確保するだけ。マスクが決まったら描き直す
  drawVersionBits(grid)
}

function drawCodewords(grid: Grid, codewords: number[]): void {
  const n = grid.size
  let i = 0
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? n - 1 - vert : vert
        if (!grid.isFunction[y][x] && i < codewords.length * 8) {
          grid.modules[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1
          i++
        }
      }
    }
  }
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

function applyMask(grid: Grid, mask: number): void {
  const fn = MASKS[mask]
  for (let y = 0; y < grid.size; y++) {
    for (let x = 0; x < grid.size; x++) {
      if (!grid.isFunction[y][x] && fn(x, y)) grid.modules[y][x] = !grid.modules[y][x]
    }
  }
}

const FINDER_LIKE = [
  [true, false, true, true, true, false, true, false, false, false, false],
  [false, false, false, false, true, false, true, true, true, false, true],
]

function linePenalty(line: boolean[]): number {
  let penalty = 0
  let run = 1
  for (let i = 1; i <= line.length; i++) {
    if (i < line.length && line[i] === line[i - 1]) {
      run++
    } else {
      if (run >= 5) penalty += 3 + (run - 5)
      run = 1
    }
  }
  for (let i = 0; i + 11 <= line.length; i++) {
    for (const pattern of FINDER_LIKE) {
      if (pattern.every((v, k) => line[i + k] === v)) penalty += 40
    }
  }
  return penalty
}

/** 規格の 4 つの減点規則(同色の連続・2×2 の塊・位置検出に似た並び・黒の割合) */
function penaltyScore(m: boolean[][]): number {
  const n = m.length
  let penalty = 0
  for (let y = 0; y < n; y++) penalty += linePenalty(m[y])
  for (let x = 0; x < n; x++) penalty += linePenalty(m.map((row) => row[x]))
  for (let y = 0; y + 1 < n; y++) {
    for (let x = 0; x + 1 < n; x++) {
      const c = m[y][x]
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) penalty += 3
    }
  }
  const dark = m.reduce((acc, row) => acc + row.filter(Boolean).length, 0)
  const total = n * n
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1
  return penalty + Math.max(0, k) * 10
}

export interface QrMatrix {
  version: number
  mask: number
  size: number
  /** modules[y][x] が true なら黒 */
  modules: boolean[][]
}

export interface QrOptions {
  /** マスクを固定する(テスト用)。省略すると減点が一番少ないものを選ぶ */
  mask?: number
}

/** 文字列(UTF-8)を QR コードの白黒の2次元配列にする。入りきらなければ例外 */
export function encodeQr(text: string, options: QrOptions = {}): QrMatrix {
  const bytes = utf8Bytes(text)
  let version = 1
  while (version <= QR_MAX_VERSION && bytes.length > byteCapacity(version)) version++
  if (version > QR_MAX_VERSION) {
    throw new Error(`QR コードに入りきりません(${bytes.length} バイト。最大 ${byteCapacity(QR_MAX_VERSION)} バイト)`)
  }
  const codewords = addEccAndInterleave(encodeDataCodewords(bytes, version), version)

  const build = (mask: number): Grid => {
    const grid = new Grid(version)
    drawFunctionPatterns(grid)
    drawCodewords(grid, codewords)
    applyMask(grid, mask)
    drawFormatBits(grid, mask)
    return grid
  }

  let bestMask = options.mask ?? 0
  let best = build(bestMask)
  if (options.mask === undefined) {
    let bestScore = penaltyScore(best.modules)
    for (let mask = 1; mask < 8; mask++) {
      const grid = build(mask)
      const score = penaltyScore(grid.modules)
      if (score < bestScore) {
        bestScore = score
        bestMask = mask
        best = grid
      }
    }
  }
  return { version, mask: bestMask, size: best.size, modules: best.modules }
}

/**
 * QR コードの SVG 文字列。周りに 4 モジュールの白い余白(規格の静寂域)を付ける。
 * 黒い部分を 1 本の path にまとめるので、型番 7 でも軽い。
 */
export function qrSvg(text: string, options: { dark?: string; light?: string; margin?: number } = {}): string {
  const { dark = '#000', light = '#fff', margin = 4 } = options
  const { size, modules } = encodeQr(text)
  const full = size + margin * 2
  let d = ''
  modules.forEach((row, y) => {
    row.forEach((on, x) => {
      if (on) d += `M${x + margin} ${y + margin}h1v1h-1z`
    })
  })
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges">` +
    `<rect width="${full}" height="${full}" fill="${light}"/>` +
    `<path d="${d}" fill="${dark}"/></svg>`
  )
}
