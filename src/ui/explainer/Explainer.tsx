import { GapDiagram } from './GapDiagram'

// サイト下部の解説（specs/005-site-explainer）。
// 憲法 III・VI に従い、考え方と工夫を言葉で書く。数値、しきい値、結果の数字、本体へのリンクは置かない。
// 憲法 V に従い、安全はコード側の決まった規則が受け持つと書く。評価に使うモデルの名前は出さない。

/** 外に出すリンクは先行研究の論文だけ。 */
export const PAPER_URL = 'https://arxiv.org/html/2610.01834v3'

export function Explainer() {
  return (
    <section className="explainer" aria-labelledby="explainer-title">
      <div className="explainer-inner">
        <h2 id="explainer-title" className="explainer-title">
          morphjev のしくみ
        </h2>

        <article className="explainer-part ds-card ds-card-padded" aria-labelledby="explainer-why">
          <h3 id="explainer-why" className="explainer-heading">
            制御手法を選んだ理由
          </h3>
          <p>
            ロボットに次の一手を直接考えさせると、物理の予測と良し悪しの判断を一度に背負わせることになります。morphjev
            はこの2つを分け、安全も別に受け持たせました。
          </p>
          <ul className="explainer-list">
            <li>
              <strong>予測はコードが受け持つ：</strong>
              「近づく」「つかむ」「運ぶ」「置く」といったスキルの候補を、動かす前に物理シミュレーションで少し先まで試します。
            </li>
            <li>
              <strong>判断は評価役が受け持つ：</strong>
              うまくいきそうか、ぶつかりそうか、つかみが安定するか、どれくらいかかるかを添えた候補から、評価役が1つを選びます。評価役は文章を書かず、どれを選ぶか、どれだけ良いかを、決まった形の答えとその確からしさで返します（型付きの判断）。トルクや関節角を直接は選ばせません。
            </li>
            <li>
              <strong>安全はコードが受け持つ：</strong>
              安全の条件を満たさない候補は、評価役が選ぶ前に決まった規則で外します。評価役の自信の度合いは、安全の保証には使いません。
            </li>
          </ul>
          <p>
            スキルは入口と出口の型を持つ部品として扱います。型が合う部品だけがつながるので、「近づいて、つかんで、運んで、置く」と組み合わせても途中で辻褄が合わなくなりません。この組み立て方には圏論の考え方を使っています。
          </p>
          <p>
            この分け方は、評価役にトルクを選ばせた場合と、コードが試したスキルから選ばせた場合を比べた
            <a href={PAPER_URL}>先行研究の論文</a>
            に基づいています。
          </p>
        </article>

        <article className="explainer-part ds-card ds-card-padded" aria-labelledby="explainer-gap">
          <h3 id="explainer-gap" className="explainer-heading">
            計画と実行のずれのモデル化
          </h3>
          <p>morphjev は、同じスキルの組み立てに対して物理の世界を2つ用意しています。</p>
          <ul className="explainer-list">
            <li>
              <strong>先読みの世界：</strong>
              滑りやすさや重さが標準どおりで、押されることもない世界です。候補を試すのに使います。
            </li>
            <li>
              <strong>実行の世界：</strong>
              滑りやすさや重さが少しずつ違い、運ぶ途中で横から押されることもある世界です。実際の結果はこちらで起きます。
            </li>
          </ul>
          <p>
            ロボットが読むキューブの位置や関節の角度にも、ぶれを入れています。先読みの見込みと実際の結果がずれるのは、この2つの世界の差のためです。上の半透明のゴーストは指令した姿勢、実体のアームは実際の姿勢で、2つの差がこのずれです。目的の状態に着かなかったときは、観測し直して立て直しの一手を選びます。
          </p>
          <GapDiagram />
        </article>

        <article className="explainer-part ds-card ds-card-padded" aria-labelledby="explainer-craft">
          <h3 id="explainer-craft" className="explainer-heading">
            特異点回避とパラメータ設計の工夫
          </h3>
          <p>見た目は同じ「つかんで運ぶ」でも、裏ではいくつかの工夫で崩れにくくしています。</p>
          <ul className="explainer-list">
            <li>
              <strong>特異点と可動域の端を避ける：</strong>
              手先の目標から関節の角度を求める計算には、腕が伸びきった姿勢でも暴れにくい解き方（減衰最小二乗法）を使っています。届きにくい場所では向きより位置を先に合わせ、可動域から出そうな関節はその回だけ止めて解き直します。それでも届かない目標は、動かす前に候補から外します。
            </li>
            <li>
              <strong>実物に近い関節の動き：</strong>
              関節の速さの上限が実物のサーボの仕様に近くなるよう、モデルのパラメータを決めています。指令も急に飛ばさず、なめらかに目標へ近づけます。
            </li>
            <li>
              <strong>候補はパラメータ違いで用意：</strong>
              同じスキルでも、近づく高さやずらし方を変えた候補を数本並べます。パラメータの範囲はスキルの約束事として決めてあり、範囲の外の候補は作れません。
            </li>
            <li>
              <strong>先読みは何通りか試す：</strong>
              見えている位置にはぶれがあるので、ありうる位置を何通りか仮定して先読みし、うまくいった割合を見込みにします。
            </li>
            <li>
              <strong>わからないものは安全とみなさない：</strong>
              先読みの計算が破綻した候補や、時間内に終わらなかった候補も外します。
            </li>
            <li>
              <strong>一手ごとに確かめる：</strong>
              動かすたびに観測し直し、目的の状態に着いたかをコードで確かめてから次の一手を選びます。
            </li>
          </ul>
        </article>
      </div>
    </section>
  )
}
