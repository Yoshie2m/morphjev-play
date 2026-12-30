// 計画と実行のずれの構成図。狭い画面でも文字が小さくならないよう、SVG ではなく HTML の並びで描く。
// 上の段（先読みの世界）で候補を試して選び、下の段（実行の世界）で実行して確かめ、また上の段に戻る。

interface Step {
  readonly name: string
  readonly note: string
}

const PLAN: readonly Step[] = [
  { name: '観測する', note: '位置と角度を読む（ぶれが入る）' },
  { name: '先読みする', note: '候補を乱れのない世界で何通りか試す' },
  { name: '安全で外す', note: '条件に合わない候補を規則で除く' },
  { name: '評価役が選ぶ', note: '見込みを添えた候補から1つ選ぶ' },
]

const EXEC: readonly Step[] = [
  { name: '実行する', note: '指令どおりに関節を動かす' },
  { name: '着いたか確かめる', note: '目的の状態かをコードで検査' },
  { name: '次の一手へ', note: '着かなければ立て直しを選ぶ' },
]

function Steps({ steps, label }: { steps: readonly Step[]; label: string }) {
  return (
    <ol className="gap-steps" aria-label={label}>
      {steps.map((s) => (
        <li key={s.name} className="gap-step">
          <strong className="gap-step-name">{s.name}</strong>
          <span className="gap-step-note">{s.note}</span>
        </li>
      ))}
    </ol>
  )
}

export function GapDiagram() {
  return (
    <figure className="gap-diagram" aria-labelledby="gap-diagram-title">
      <p id="gap-diagram-title" className="gap-diagram-title">
        先読みは乱れのない世界で、結果は乱れのある世界で起きる
      </p>
      <div className="gap-lane gap-lane-plan">
        <p className="gap-lane-name">計画側（先読みの世界）</p>
        <Steps steps={PLAN} label="計画側の流れ" />
      </div>
      <p className="gap-link">
        <span aria-hidden="true">↓</span> 選んだ一手を実行する
      </p>
      <div className="gap-lane gap-lane-exec">
        <p className="gap-lane-name">実行側（乱れのある世界）</p>
        <Steps steps={EXEC} label="実行側の流れ" />
        <p className="gap-disturb">
          <strong>実行側だけの乱れ：</strong>滑りやすさ・重さの違い、運ぶ途中で押す力。先読みはこれを知りません。
        </p>
      </div>
      <p className="gap-link">
        <span aria-hidden="true">↑</span> 次の場面で観測し直して、計画側に戻る
      </p>
      <figcaption className="gap-caption">2つの世界の差が、上で見せているゴーストと実体のずれになります。</figcaption>
    </figure>
  )
}
