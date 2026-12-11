import { Link } from 'react-router-dom'

/**
 * トップのファーストビュー。開いた瞬間に「気まずい値段の交渉を AI に任せるフリマ」だと伝える。
 * 言い過ぎない:AI に任せるのは値段の交渉と商品の質問だけ(ふつうの価格交渉・購入後のやり取りは人のまま)。
 * 主のボタンは AI ライブ競り、副のボタンはログインなしで見られる AI 交渉の自動再生。
 */
export function HeroBanner() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__body">
        <p className="hero__eyebrow">
          <span className="live-dot" aria-hidden />
          LIVE ・ 次世代 AI フリマ
        </p>
        <h1 className="hero__title" id="hero-title">
          {/* 1 行ずつ折り返さない塊にする(語の途中で切れないように) */}
          <span className="hero__line">値段の交渉は、</span>
          <span className="hero__line">AI どうしで。</span>
        </h1>
        <p className="hero__lead">
          気まずい値下げのお願いは AI どうしの交渉で、商品の質問は AI 専属店員がその場で。金額を決めるのは、公開した規則です。
        </p>
        <div className="hero__ctas">
          <Link to="/live/new" className="hero__cta hero__cta--primary">
            🔴 AI ライブ競りに参加・開催
          </Link>
          <Link to="/playground?autoplay=1" className="hero__cta hero__cta--glass">
            <span>
              AI 交渉を今すぐ見る<span className="hero__cta-note">(ログイン不要)</span>
            </span>
          </Link>
        </div>
      </div>

      {/* 右側の飾り: 2 つの AI が向き合い、そのあいだに方針のバッジ。読み上げでは飛ばす */}
      <div className="hero__art" aria-hidden>
        <div className="hero__pin hero__pin--buyer">
          <span className="hero__pin-dot" />
          買い手の AI
        </div>
        <div className="hero__rule">口は AI に、値段は規則に</div>
        <div className="hero__pin hero__pin--seller">
          <span className="hero__pin-dot" />
          出品者の AI
        </div>
      </div>
    </section>
  )
}
