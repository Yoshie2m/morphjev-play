# morphjev Play

morphjev Play は、ロボット制御シミュレーション morphjev の動きを、ブラウザでさわって確かめられるデモサイトです。ロボットアーム（SO-101）がキューブを箱へ運ぶところに、滑りやすさやセンサーのノイズ、横から押す力を加えて、計画と実際の動きがどうずれ、どう立て直すかを見られます。

> 公開URL：<https://morphjev-play.k-yossi1231.workers.dev/>

## できること

| プリセット | 変えるもの |
| --- | --- |
| 通常 | 何も変えない、基準の動き |
| 氷の上 | 机やキューブを滑りやすくする |
| センサーノイズ大 | キューブの位置の見え方をぶれさせる |
| 外乱テスト | 運ぶ途中で横から押す |

- プリセットごとに、強さを段階で選べます。
- 半透明の「ゴースト」は指令した姿勢、実体のアームは実際の姿勢です。2つの差が、計画と実行のずれです。
- 判断パネルでは、いまの動作の候補、どれが選ばれたか、安全確認で外された候補とその理由を見られます。うまくいく見込みは「高・中・低」の目安で示します。

## しくみ

2段階で作ります。どちらの段階でも描画は同じで、データの出どころだけが変わります。

| 段階 | データの出どころ | 状況 |
| --- | --- | --- |
| 段階1：記録の再生 | morphjev（Python と MuJoCo）で回したエピソードを書き出した JSON | 開発中 |
| 段階2：リアルタイム | ブラウザで動く MuJoCo（公式 WebAssembly 版） | 計画中 |

制御の考え方と工夫は、サイト下部の解説で言葉で紹介します。制御のパラメータやしきい値の数値、本体の実験結果は載せません。morphjev 本体のリポジトリは公開していないため、このリポジトリは見せ方に集中します。

使う技術：Vite、React、TypeScript、react-three-fiber（Three.js）。段階2では MuJoCo の WebAssembly 版を加えます。公開先は Cloudflare Workers（静的アセット）です。

## 開発の進め方（仕様駆動）

このリポジトリは [GitHub Spec Kit](https://github.com/github/spec-kit) を使い、仕様から先に書いて開発します。morphjev 本体と同じ進め方です。

1. 原則を決める：`.specify/memory/constitution.md`（`/speckit-constitution`）
2. 何を・なぜ作るかを書く：`specs/NNN-<機能名>/spec.md`（`/speckit-specify`、あいまいな点は `/speckit-clarify`）
3. どう作るかを決める：`plan.md`、`research.md`、`data-model.md`、`contracts/`、`quickstart.md`（`/speckit-plan`）
4. 作業に分ける：`tasks.md`（`/speckit-tasks`、仕様との食い違いは `/speckit-analyze` で確かめる）
5. 実装する：`/speckit-implement`

- 仕様の正は `specs/` です。変えたいときは、コードより先に仕様を直します。
- 1つの機能に1つのフォルダを作り、番号は 001 から順に振ります。
- `data-model.md` は、下の「設計」にあるコンテキストの言葉で書きます。

## 設計（ドメイン駆動設計）

ドメイン駆動設計（DDD）の考え方で、サイトを5つの境界づけられたコンテキストに分けます。用語は [docs/glossary.md](docs/glossary.md)、モデルの詳細は [docs/domain-model.md](docs/domain-model.md) を正とします。

| コンテキスト | 受け持つこと |
| --- | --- |
| Scenario（シナリオ） | プリセットと段階の組み合わせと、どのエピソードを見せるか |
| Feed（データ供給） | フレームの受け口 `FrameSource`。段階1は JSON、段階2はシミュレーションから |
| Playback（再生） | 再生位置、速度、一時停止、好きな時刻への移動 |
| Stage（舞台） | 3D表示、ゴースト、力の矢印、手先の軌跡、視点 |
| Insight（判断の見える化） | 候補、選択、予測と結果の比べ方をパネルに出す |

~~~mermaid
flowchart LR
    Stage --> Playback
    Insight --> Playback
    Scenario --> Feed
    Playback --> Feed
    Feed -. 腐敗防止層 .-> Export["morphjev の書き出し（JSON・シーン）"]
    Feed -. 腐敗防止層 .-> Wasm["MuJoCo WebAssembly 版"]
~~~

矢印は「A が B を使う」です。

- ドメインのコード（`src/domain/`）は React、Three.js、MuJoCo を import しません。
- morphjev の書き出し形式と MuJoCo の配列は、Feed の腐敗防止層（`src/adapters/`）でサイトのモデルに変えます。座標の向きと四元数の並びの違いも、ここだけで吸収します。
- Stage と Insight は、Playback から今のフレームとステップを受け取るだけです。段階1から段階2に移っても書き換えません。
- 射、先読み、veto、事後条件など morphjev と共通の言葉は、morphjev の用語に合わせます。本体は公開していないので、サイトで使う共通の言葉も [docs/glossary.md](docs/glossary.md) に短く載せます。

## リポジトリ構成

~~~text
morphjev-play/
├── .specify/          Spec Kit の原則（memory/）、テンプレート、スクリプト
├── .claude/skills/    Spec Kit のコマンド（speckit-*）
├── specs/             機能ごとの仕様（spec → plan → tasks）
├── docs/              用語集、ドメインモデル
├── src/
│   ├── domain/        コンテキストごとのモデル（scenario, feed, playback, insight）
│   ├── adapters/      腐敗防止層（morphjev の書き出し、MuJoCo WebAssembly 版）
│   └── ui/            React と react-three-fiber の画面（stage, panels）
├── public/
│   ├── scene/         シーン（MJCF、メッシュ、ライセンス）
│   └── episodes/      プリセットと段階ごとのエピソード JSON
└── tests/
~~~

## ローカルで動かす（予定）

~~~sh
npm install
npm run dev
~~~

エピソード JSON とシーンは morphjev 本体の書き出しスクリプトで作り、`public/episodes/` と `public/scene/` に置きます。いまは4つのプリセットの全段階、13本を置いています。どれも評価役が候補を選んだ記録です。

## 公開する（Cloudflare Workers）

サイトは Cloudflare Workers の静的アセットとして、GitHub の main をつないで公開します。Worker のスクリプトはなく、`dist/` のファイルをそのまま配ります。設定は `wrangler.jsonc` にあります。

| 項目 | 設定 |
| --- | --- |
| Worker の名前 | `morphjev-play`（`wrangler.jsonc` の `name` と同じにする） |
| ビルドコマンド | `npm run build:publish` |
| デプロイコマンド | `npx wrangler deploy` |
| Node | 22（`.nvmrc`） |
| ビルドの変数 | `SITE_URL`（独自のドメインにしたときだけ） |

- `npm run build:publish` は、`public/episodes/` と `public/scene/` に morphjev で書き出した記録がそろっていないとき、仮データが混じっているときに止まります。ビルドが止まると、デプロイまで進みません。開発用の見本（`public/samples/`）は公開するサイトに入りません。
- 応答ヘッダーは `public/_headers` に書きます。段階2に進むときは、そこに COOP と COEP を足します。

## 状況

- [ ] 001 エピソードの再生（段階1）
- [ ] 002 プリセットと段階の切り替え
- [ ] 003 判断パネル
- [ ] 004 ブラウザでのリアルタイム実行（段階2）
- [ ] 005 サイト下部の解説
- [ ] 006 2 つの選び方を並べて再生する
- [ ] 007 条件を舞台で見せる（氷の机、ぶれの雲）

## 関連

- morphjev：シミュレーションと判断の本体（リポジトリは非公開）
- 名前の書き方：正式名は morphjev Play（morphjev は文の頭でも小文字、Play だけ大文字）。URL とリポジトリ名は morphjev-play です。

## ライセンスと出典

- このリポジトリ：[Apache-2.0](LICENSE)
- ロボットモデル：[MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie) の SO-101（Apache-2.0）。`public/scene/` に LICENSE を同梱します。
- 物理エンジン：[MuJoCo](https://github.com/google-deepmind/mujoco)（Apache-2.0）
- morphjev と morphjev Play は、TypeSafe AI とは関係のない独立したプロジェクトです。
