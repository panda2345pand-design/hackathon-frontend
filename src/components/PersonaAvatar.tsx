import { useId, type ReactNode } from 'react'
import type { NegotiationPersona } from '../types'

/**
 * 交渉キャラ 10 種(src/lib/personas.ts の一覧)の顔アイコン。
 * 外部の画像を使わず、ここで描いた SVG だけで作る。色は Nego のテーマ(src/theme.ts の緑と灰色)と、
 * ライブ競りで使っている金色(#f59e0b)と、その淡い色だけ。丸い背景の上に、やさしい線の顔を描く。
 * キャラが変えるのは口調だけなので、絵も金額に関係する情報は持たない。
 */

const INK = '#353a37'
const HAIR = '#4d514e'
const GREEN = '#02765d'
const GREEN_SOFT = '#a8d8c9'
const GOLD = '#f59e0b'
const GOLD_SOFT = '#fbd38d'

type PersonaId = NegotiationPersona

/** 顔の輪郭(中心 24,27・半径 13)。どのキャラも同じ形 */
const face = <circle cx="24" cy="27" r="13" fill="#fff" stroke={INK} strokeWidth="1.8" />
/** 肩(背景の丸からはみ出す分は clipPath で切る) */
const shoulders = (fill: string) => <path d="M7 49 Q9 39.5 24 39.5 Q39 39.5 41 49 Z" fill={fill} stroke={INK} strokeWidth="1.6" />

const ART: Record<PersonaId, { bg: string; body: ReactNode }> = {
  standard: {
    bg: '#e9f5f1',
    body: (
      <>
        {shoulders(GREEN_SOFT)}
        {face}
        {/* 前髪 */}
        <path d="M11.2 26 A13 13 0 0 1 36.8 26 Q31 20.5 24 20.5 Q17 20.5 11.2 26 Z" fill={HAIR} />
        <circle cx="19.5" cy="27" r="1.6" fill={INK} />
        <circle cx="28.5" cy="27" r="1.6" fill={INK} />
        <circle cx="16.8" cy="31" r="1.8" fill={GREEN_SOFT} />
        <circle cx="31.2" cy="31" r="1.8" fill={GREEN_SOFT} />
        <path d="M20 32 Q24 35.5 28 32" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
  },
  osaka: {
    bg: '#fdf0d9',
    body: (
      <>
        {/* しま模様の服 */}
        {shoulders(GOLD)}
        <path d="M13 43 l2 4 M19 41 l1.5 4 M29 41 l-1.5 4 M35 43 l-2 4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        {/* パーマのくるくる(顔の後ろ) */}
        {[
          [12.5, 22],
          [15.5, 16],
          [21, 12.8],
          [27, 12.8],
          [32.5, 16],
          [35.5, 22],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="4.6" fill={HAIR} />
        ))}
        {face}
        {/* 前髪のくるくる */}
        {[
          [17, 18],
          [22, 16.4],
          [27, 16.6],
          [31.5, 18.6],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="3.3" fill={HAIR} />
        ))}
        {/* にっこり目と、大きく笑う口 */}
        <path d="M17.6 27 Q19.5 24.8 21.4 27 M26.6 27 Q28.5 24.8 30.4 27" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="16.6" cy="30.6" r="2" fill={GOLD_SOFT} />
        <circle cx="31.4" cy="30.6" r="2" fill={GOLD_SOFT} />
        <path d="M19.5 31 Q24 31.8 28.5 31 Q27.6 36.4 24 36.4 Q20.4 36.4 19.5 31 Z" fill="#fff" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
      </>
    ),
  },
  butler: {
    bg: '#eeeeec',
    body: (
      <>
        {/* 黒い上着・白いシャツ・緑の蝶ネクタイ */}
        {shoulders(INK)}
        <path d="M19.5 39.8 L24 46 L28.5 39.8 Z" fill="#fff" />
        <path d="M24 42 L19.6 39.8 L19.6 44.2 Z M24 42 L28.4 39.8 L28.4 44.2 Z" fill={GREEN} stroke={GREEN} strokeWidth="1" strokeLinejoin="round" />
        {face}
        {/* 七三に分けた髪 */}
        <path d="M11.2 26 A13 13 0 0 1 36.8 26 Q35 21 29 19.6 Q27.5 21.6 26 22 Q26.4 20.6 26.2 19.4 Q16 19.6 11.2 26 Z" fill={INK} />
        {/* 落ち着いた目(細い線)と、口ひげ */}
        <path d="M17.8 27 h3.4 M26.8 27 h3.4" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M18.6 32.6 Q21.3 30 24 31.8 Q26.7 30 29.4 32.6 Q26.7 33.6 24 32.6 Q21.3 33.6 18.6 32.6 Z"
          fill={INK}
          stroke={INK}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
      </>
    ),
  },
  direct: {
    bg: '#d3ece4',
    body: (
      <>
        {shoulders(GREEN)}
        {face}
        {/* つんつんの髪 */}
        <path
          d="M11.2 26 L11 18.5 L14.6 20 L15.6 13.2 L19.4 16.4 L23.4 10.8 L26.4 16 L31.2 12.6 L32.2 18.6 L36.4 17.6 L36.8 26 Q31 21 24 21 Q17 21 11.2 26 Z"
          fill={HAIR}
          strokeLinejoin="round"
        />
        {/* はちまき(結び目は右) */}
        <path d="M11.4 23.4 Q24 18.6 36.6 23.4 L36.4 26 Q24 21.4 11.6 26 Z" fill={GREEN} />
        <path d="M36 24.4 L41.5 21.5 L40.6 25 L42.6 27.6 Z" fill={GREEN} stroke={GREEN} strokeWidth="1" strokeLinejoin="round" />
        {/* きらきらの目と、大きく開けた口 */}
        <circle cx="19.5" cy="29" r="2.2" fill={INK} />
        <circle cx="28.5" cy="29" r="2.2" fill={INK} />
        <circle cx="20.2" cy="28.2" r="0.8" fill="#fff" />
        <circle cx="29.2" cy="28.2" r="0.8" fill="#fff" />
        <path d="M20 32.4 H28 Q28 36.8 24 36.8 Q20 36.8 20 32.4 Z" fill="#fff" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
        {/* 熱意の光 */}
        <path d="M40 7 Q40.6 10.4 44 11 Q40.6 11.6 40 15 Q39.4 11.6 36 11 Q39.4 10.4 40 7 Z" fill={GOLD} />
      </>
    ),
  },
  kyoto: {
    bg: '#e9f5f1',
    body: (
      <>
        {/* 着物(緑)と白い襟。左を上に重ねる */}
        {shoulders(GREEN)}
        <path d="M18.5 39.8 L24 47 M29.5 39.8 L22.4 45" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        {/* まとめ髪のおだんご */}
        <circle cx="24" cy="12.4" r="5.2" fill={INK} />
        {face}
        <path d="M11.2 26 A13 13 0 0 1 36.8 26 Q33.5 19.6 24 19.2 Q14.5 19.6 11.2 26 Z" fill={INK} />
        {/* かんざし */}
        <path d="M27.4 10 L34.6 5.6" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="35" cy="5.4" r="1.7" fill={GOLD} />
        {/* ほほえむ目と、小さな口 */}
        <path d="M17.8 26.6 Q19.6 28.4 21.4 26.6 M26.6 26.6 Q28.4 28.4 30.2 26.6" fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="16.8" cy="30.8" r="1.8" fill={GREEN_SOFT} />
        <circle cx="31.2" cy="30.8" r="1.8" fill={GREEN_SOFT} />
        <path d="M22 32.6 Q24 34.2 26 32.6" fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
      </>
    ),
  },
  edokko: {
    bg: '#e6e7e4',
    body: (
      <>
        {/* はっぴ(緑)と白い襟 */}
        {shoulders(GREEN)}
        <path d="M17 40.4 Q18.5 44 19.5 49 M31 40.4 Q29.5 44 28.5 49" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        {face}
        {/* 短く刈った髪 */}
        <path d="M11.2 25 Q11.4 14.8 24 14 Q36.6 14.8 36.8 25 Q30 21.4 24 21.4 Q18 21.4 11.2 25 Z" fill={HAIR} />
        {/* ねじりはちまき(白)。結び目は左の前 */}
        <path d="M11 22.6 Q24 17.6 37 22.6 L36.8 25.6 Q24 20.8 11.2 25.6 Z" fill="#fff" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M16 21.6 l1.4 2.4 M21 20.4 l1.4 2.4 M26 20.4 l1.4 2.4 M31 21.4 l1.4 2.4" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="12.6" cy="23.4" r="2.4" fill="#fff" stroke={INK} strokeWidth="1.4" />
        {/* 太いまゆと、歯を見せて笑う口 */}
        <path d="M17.4 27 L21.6 27.6 M30.6 27 L26.4 27.6" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        <circle cx="19.6" cy="30" r="1.5" fill={INK} />
        <circle cx="28.4" cy="30" r="1.5" fill={INK} />
        <path d="M19.4 33 H28.6 Q27.6 37 24 37 Q20.4 37 19.4 33 Z" fill="#fff" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M19.8 34.6 H28.2" stroke={INK} strokeWidth="1" />
      </>
    ),
  },
  samurai: {
    bg: '#d3ece4',
    body: (
      <>
        {/* 肩の張った裃(かみしも) */}
        <path d="M3 41 L17 38.6 Q24 41 31 38.6 L45 41 L45 49 L3 49 Z" fill={GREEN} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M19 39.6 L24 46 L29 39.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        {face}
        {/* 両わきの髪と、頭の上のまげ */}
        <path d="M11.2 28 Q10.6 19.8 15.4 17.4 Q14.4 22.4 15 28 Z M36.8 28 Q37.4 19.8 32.6 17.4 Q33.6 22.4 33 28 Z" fill={INK} />
        <rect x="19.6" y="11.2" width="8.8" height="3.6" rx="1.8" fill={INK} />
        <path d="M24 14.8 V16.6" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        {/* きりっとしたまゆと目、一文字の口 */}
        <path d="M17.4 24.4 L21.8 25.8 M30.6 24.4 L26.2 25.8" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        <path d="M18.2 28.4 h3.4 M26.4 28.4 h3.4" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
        <path d="M21 33.4 h6" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
  },
  gyaru: {
    bg: '#fdf0d9',
    body: (
      <>
        {/* 肩まで届く明るい髪(顔の後ろ) */}
        <path d="M9.4 44 Q7.4 30 10.4 21 Q14.4 11.6 24 11.4 Q33.6 11.6 37.6 21 Q40.6 30 38.6 44 Z" fill={GOLD_SOFT} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
        {shoulders(GREEN_SOFT)}
        {face}
        <path d="M11.2 26 A13 13 0 0 1 36.8 26 Q33 17.8 26 18.8 Q22 22.6 11.2 26 Z" fill={GOLD_SOFT} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
        {/* 左は大きな目、右はウインク */}
        <circle cx="19.4" cy="28" r="2.3" fill={INK} />
        <circle cx="20.1" cy="27.2" r="0.85" fill="#fff" />
        <path d="M17 25.4 L16 24.4 M18.6 25.2 L18.2 24" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
        <path d="M26.6 28.4 Q28.4 26.4 30.2 28.4" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="16.6" cy="31.6" r="1.9" fill={GOLD_SOFT} />
        <circle cx="31.4" cy="31.6" r="1.9" fill={GOLD_SOFT} />
        <path d="M20.6 32.4 Q24 33.4 27.4 32.4 Q26.4 36 24 36 Q21.6 36 20.6 32.4 Z" fill="#fff" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        {/* きらっ */}
        <path d="M39.6 8 Q40.1 10.9 43 11.4 Q40.1 11.9 39.6 14.8 Q39.1 11.9 36.2 11.4 Q39.1 10.9 39.6 8 Z" fill={GOLD} />
      </>
    ),
  },
  analyst: {
    bg: '#eeeeec',
    body: (
      <>
        {/* 白いシャツと緑のネクタイ、灰色の上着 */}
        {shoulders('#8a8d8a')}
        <path d="M19.5 39.8 L24 46.4 L28.5 39.8 Z" fill="#fff" />
        <path d="M24 41 L25.4 43 L24 48.4 L22.6 43 Z" fill={GREEN} />
        {face}
        {/* 横に分けた短い髪 */}
        <path d="M11.2 26 A13 13 0 0 1 36.8 26 Q35.4 20.6 30 19.6 Q21.4 21.8 12.2 22.6 Q11.4 24 11.2 26 Z" fill={HAIR} />
        {/* 四角いめがね */}
        <rect x="15.8" y="25.2" width="7" height="5.2" rx="1.6" fill="none" stroke={INK} strokeWidth="1.5" />
        <rect x="25.2" y="25.2" width="7" height="5.2" rx="1.6" fill="none" stroke={INK} strokeWidth="1.5" />
        <path d="M22.8 27.4 h2.4" stroke={INK} strokeWidth="1.4" />
        <circle cx="19.3" cy="27.8" r="1.2" fill={INK} />
        <circle cx="28.7" cy="27.8" r="1.2" fill={INK} />
        <path d="M21.6 33.6 h4.8" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
        {/* 右上の小さな棒グラフ(数字で考える人のしるし) */}
        <path d="M37 15 V12.4 M40 15 V10 M43 15 V7.6" stroke={GREEN} strokeWidth="2.2" strokeLinecap="round" />
      </>
    ),
  },
  neko: {
    bg: '#e9f5f1',
    body: (
      <>
        {shoulders('#dcdedc')}
        {/* 三角の耳(内側は淡い金色) */}
        <path d="M12.6 22.4 L13.4 10.6 L22 17.4 Z M35.4 22.4 L34.6 10.6 L26 17.4 Z" fill="#dcdedc" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M15 18.6 L15.4 14 L18.8 16.8 Z M33 18.6 L32.6 14 L29.2 16.8 Z" fill={GOLD_SOFT} />
        <circle cx="24" cy="27" r="13" fill="#dcdedc" stroke={INK} strokeWidth="1.8" />
        {/* 頭のしま */}
        <path d="M20.6 15 V18.4 M24 14.2 V18.6 M27.4 15 V18.4" stroke={HAIR} strokeWidth="1.8" strokeLinecap="round" />
        {/* ねむそうな目、ω の口、ひげ */}
        <path d="M17.4 27 Q19.4 28.8 21.4 27 M26.6 27 Q28.6 28.8 30.6 27" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        <path d="M23 30.6 L24 31.6 L25 30.6 Z" fill={INK} stroke={INK} strokeWidth="1" strokeLinejoin="round" />
        <path d="M21 32.8 Q22.5 34.6 24 32.4 Q25.5 34.6 27 32.8" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        <path d="M8.4 29.8 L15.4 30.8 M8.8 33.6 L15.4 32.6 M39.6 29.8 L32.6 30.8 M39.2 33.6 L32.6 32.6" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
        {/* のんびり z */}
        <path d="M36.6 7.4 H41 L36.6 12 H41" fill="none" stroke={GREEN} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
}

function toPersonaId(value: string | null | undefined): PersonaId {
  return typeof value === 'string' && Object.hasOwn(ART, value) ? (value as PersonaId) : 'standard'
}

interface PersonaAvatarProps {
  /** キャラの ID。知らない ID(古い・新しいバックエンド)は標準の顔にする */
  persona: string | null | undefined
  size?: number
  className?: string
  /** 名前がすぐ横に書いてあるときは省く(読み上げで二重にならないよう、絵は飾りとして扱う) */
  label?: string
}

export function PersonaAvatar({ persona, size = 32, className, label }: PersonaAvatarProps) {
  const id = toPersonaId(persona)
  const clipId = `persona-clip-${useId().replace(/:/g, '')}`
  const art = ART[id]
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={className ? `persona-avatar ${className}` : 'persona-avatar'}
      data-persona={id}
      data-testid="persona-avatar"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      focusable="false"
      style={{ flex: 'none', display: 'block' }}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="24" cy="24" r="24" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width="48" height="48" fill={art.bg} />
        {art.body}
      </g>
    </svg>
  )
}
