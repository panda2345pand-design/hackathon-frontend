import type { ReactNode } from 'react'
import type { GenreSlug } from './genreThemes'

// 特集ページの飾り。すべて自作の SVG(実在のキャラクター・ロゴ・作品の色づかいはまねない)。
// 色は genres.css の変数(--g-accent など)を使うので、ジャンルの色と自動でそろう。

const A = 'var(--g-accent)'
const B = 'var(--g-accent-2)'
const C = 'var(--g-accent-3)'
const INK = 'var(--g-ink)'

const ART: Record<GenreSlug, ReactNode> = {
  // ペロペロキャンディ・マカロン・ハート
  kawaii: (
    <>
      <line x1="40" y1="62" x2="40" y2="110" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <circle cx="40" cy="42" r="26" fill={A} />
      <circle cx="40" cy="42" r="16" fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="10 6" />
      <circle cx="40" cy="42" r="6" fill="#fff" />
      <ellipse cx="108" cy="66" rx="26" ry="10" fill={B} />
      <rect x="84" y="68" width="48" height="8" rx="4" fill="#fff" />
      <ellipse cx="108" cy="80" rx="26" ry="10" fill={B} />
      <path d="M150 30 c-8 -10 -22 -2 -14 10 l14 14 l14 -14 c8 -12 -6 -20 -14 -10z" fill={C} />
    </>
  ),
  // ブラウン管テレビと放射線
  retro: (
    <>
      <g stroke={B} strokeWidth="3" opacity="0.6">
        {[0, 30, 60, 90, 120, 150].map((d) => (
          <line key={d} x1="140" y1="60" x2={140 + 60 * Math.cos((d * Math.PI) / 180)} y2={60 - 60 * Math.sin((d * Math.PI) / 180)} />
        ))}
      </g>
      <rect x="18" y="28" width="96" height="74" rx="10" fill={A} />
      <rect x="28" y="38" width="62" height="54" rx="12" fill="var(--g-surface)" stroke={INK} strokeWidth="3" />
      <circle cx="102" cy="48" r="5" fill={INK} />
      <circle cx="102" cy="64" r="5" fill={INK} />
      <line x1="50" y1="28" x2="36" y2="8" stroke={INK} strokeWidth="3" />
      <line x1="64" y1="28" x2="80" y2="6" stroke={INK} strokeWidth="3" />
    </>
  ),
  // 山とテント
  outdoor: (
    <>
      <path d="M0 110 L50 40 L80 80 L110 30 L170 110Z" fill={B} />
      <path d="M100 42 L110 30 L120 44 L112 40Z" fill="#fff" />
      <path d="M40 110 L72 64 L104 110Z" fill={A} />
      <path d="M72 64 L72 110 L64 110Z" fill={INK} opacity="0.35" />
      <circle cx="150" cy="28" r="12" fill={C} />
    </>
  ),
  // 星とペンライト
  oshi: (
    <>
      <rect x="30" y="20" width="16" height="70" rx="8" fill={A} transform="rotate(-20 38 55)" />
      <rect x="31" y="84" width="14" height="24" rx="4" fill={INK} transform="rotate(-20 38 55)" />
      <path d="M110 20 l8 18 l20 2 l-15 13 l5 20 l-18 -11 l-18 11 l5 -20 l-15 -13 l20 -2z" fill={B} />
      <path d="M150 74 l4 9 l10 1 l-8 7 l3 10 l-9 -6 l-9 6 l3 -10 l-8 -7 l10 -1z" fill={C} />
      <circle cx="80" cy="100" r="4" fill={B} />
    </>
  ),
  // えんぴつと付せん
  study: (
    <>
      <rect x="90" y="24" width="60" height="60" fill={C} transform="rotate(6 120 54)" />
      <line x1="100" y1="46" x2="140" y2="50" stroke={INK} strokeWidth="3" opacity="0.5" />
      <line x1="98" y1="60" x2="134" y2="64" stroke={INK} strokeWidth="3" opacity="0.5" />
      <g transform="rotate(-35 60 70)">
        <rect x="20" y="62" width="80" height="16" fill={A} />
        <path d="M100 62 L120 70 L100 78Z" fill="#f2d3a6" />
        <path d="M114 68 L120 70 L114 72Z" fill={INK} />
        <rect x="12" y="62" width="10" height="16" fill={B} />
      </g>
    </>
  ),
  // 円と線だけ
  minimal: (
    <>
      <circle cx="60" cy="60" r="38" fill="none" stroke={INK} strokeWidth="2" />
      <line x1="110" y1="20" x2="110" y2="100" stroke={INK} strokeWidth="2" />
      <rect x="126" y="70" width="30" height="30" fill={A} />
    </>
  ),
  // ステッカーとスプレーのしずく
  street: (
    <>
      <rect x="16" y="30" width="80" height="44" rx="6" fill={B} stroke={INK} strokeWidth="3" transform="rotate(-8 56 52)" />
      <text x="56" y="60" textAnchor="middle" fontSize="20" fontWeight="900" fill={INK} transform="rotate(-8 56 52)">
        DROP
      </text>
      <path d="M110 20 h50 v30 c0 6 -6 6 -6 0 v-6 c0 -4 -6 -4 -6 0 v26 c0 8 -8 8 -8 0 v-20 c0 -4 -6 -4 -6 0 v8 c0 6 -8 6 -8 0 v-38z" fill={A} />
    </>
  ),
  // 青海波と梅
  wa: (
    <>
      <g fill="none" stroke={B} strokeWidth="3">
        {[0, 1, 2].map((r) =>
          [0, 1, 2, 3].map((c) => (
            <g key={`${r}-${c}`} transform={`translate(${20 + c * 36 + (r % 2) * 18} ${50 + r * 18})`}>
              <circle r="18" />
              <circle r="11" />
            </g>
          )),
        )}
      </g>
      <g transform="translate(140 30)" fill={A}>
        {[0, 72, 144, 216, 288].map((d) => (
          <circle key={d} cx={10 * Math.cos((d * Math.PI) / 180)} cy={10 * Math.sin((d * Math.PI) / 180)} r="8" />
        ))}
        <circle r="5" fill="#fff" />
      </g>
    </>
  ),
  // 基板の線と IC
  gadget: (
    <>
      <g stroke={B} strokeWidth="3" fill="none">
        <path d="M10 30 H50 V60 H80" />
        <path d="M10 90 H40 V70 H80" />
        <path d="M120 60 H150 V20" />
        <path d="M120 80 H160" />
      </g>
      <rect x="78" y="44" width="44" height="44" rx="6" fill={A} />
      <rect x="88" y="54" width="24" height="24" rx="3" fill="var(--g-surface)" />
      {[10, 30, 50, 90, 150, 160].map((x) => (
        <circle key={x} cx={x} cy={x === 150 ? 20 : x === 160 ? 80 : x === 90 ? 30 : 30} r="4" fill={C} />
      ))}
    </>
  ),
  // 値札とハンガー
  furugi: (
    <>
      <path d="M40 40 q0 -14 14 -14 q14 0 14 12 q0 8 -14 14 L10 80 h88 L54 52" fill="none" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <g transform="rotate(12 130 60)">
        <path d="M108 30 h52 v62 h-52 l-10 -31z" fill={A} />
        <circle cx="112" cy="61" r="5" fill="var(--g-bg)" />
        <path d="M114 36 h40 v50 h-40" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="4 4" />
      </g>
    </>
  ),
}

export function GenreArt({ slug, className }: { slug: GenreSlug; className?: string }) {
  return (
    <svg viewBox="0 0 170 120" className={className} aria-hidden focusable="false">
      {ART[slug]}
    </svg>
  )
}
