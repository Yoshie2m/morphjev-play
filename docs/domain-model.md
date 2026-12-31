# ドメインモデル（コンテキストマップ・集約・外との境目）

DDD の考え方で、morphjev Play の境界づけられたコンテキストと、外との関係を示す下書き。
用語の正は [glossary.md](glossary.md)、原則は `.specify/memory/constitution.md`、仕様の正は `specs/` 配下。
書き方は morphjev 本体のドメインモデルの文書に合わせている（本体は公開しないのでリンクは置かない）。

サイトの中心は「記録または実行中のシミュレーションを、時刻に沿って見せる」ことなので、モデルの軸は時刻とフレームに置く。
このドキュメントは設計の現在地で、コードはまだない。名前は各機能の `data-model.md` で確定させ、ここに書き戻す。

## 1. 境界づけられたコンテキスト（5 つ）

| コンテキスト | 集約（ルート） | 値オブジェクト | 主な振る舞い | 外との境目 |
|---|---|---|---|---|
| Scenario | `Scenario`（プリセットと段階の組） | `PresetId`（normal / ice / noisy / push）、`Level`、`EpisodeRef` | プリセットを選ぶ、段階を選ぶ、見せるエピソードを決める | エピソードの目録（どのファイルがどの組か） |
| Feed | `Episode`（メタ情報、体と関節の名前、フレーム列、ステップ列、結果） | `Frame`、`BodyPose`（位置と向き）、`JointReading`（指令と実際）、`SimTime` | 時刻からフレームとステップを返す `FrameSource` ポート（`frameAt(t)`、`stepAt(t)`） | 腐敗防止層：`MorphjevEpisodeTranslator`（書き出した記録 → `Episode`）、`MujocoWasmSource`（段階2） |
| Playback | `PlaybackSession` | `PlaybackSpeed`（0.5 倍 / 1 倍）、`PlayState`、再生範囲 | 再生、一時停止、時刻へ移動、プリセットを替えても同じ時刻を保つ | なし（Feed のポートだけを使う） |
| Insight | `StepView`（読み取り専用のモデル） | `Candidate`、`Selection`、`PredictionVsOutcome` | 今のステップの候補と選択、予測と結果の比較を組み立てる | 公開してよい項目だけを通す規則（§4） |
| Stage | 集約なし（画面側だけ） | `CameraView`（斜め / 上 / 手先）、力の矢印の倍率 | 今のフレームを置く、ゴーストと軌跡を描く、記録の条件を見た目で示す（氷の机、ぶれの雲） | Three.js と react-three-fiber |

ドメインイベント案：`PresetSelected`、`LevelSelected`、`Seeked`、`StepEntered`（判断パネルの更新の合図）。

## 2. コンテキストマップ（依存の向き）

矢印は「A が B を使う」。**目標の向き**は次のとおり。

```mermaid
flowchart LR
    Stage --> Playback
    Insight --> Playback
    Scenario --> Feed
    Playback --> Feed
    Feed -. 腐敗防止層 .-> Export["morphjev の書き出し（記録・シーン）"]
    Feed -. 腐敗防止層 .-> Wasm["MuJoCo WebAssembly 版"]
```

規則:
- ドメインのコード（`src/domain/`）は React、Three.js、MuJoCo を import しない。import の向きはテストか lint で検査する（道具は plan で決める）。
- Stage と Insight は Playback を通してだけフレームとステップを受け取り、Feed を直接見ない（憲法 II）。
- Playback は Feed のポート `FrameSource` だけを使い、データの出どころを知らない。
- 座標の向き（z 軸が上か y 軸が上か）と四元数の並び（wxyz / xyzw）の変換は、腐敗防止層の 1 か所に閉じる。

## 3. リポジトリの外との関係

| 上流 | 下流 | 関係 | 決めておくこと |
|---|---|---|---|
| morphjev の書き出し | Feed | 顧客と供給者。書き出した記録の形式（スキーマ）を両者の公表された言語にする | 形式の持ち主は morphjev。Play は版（`schema_version`）を固定して `specs/001-episode-playback/contracts/` に写す |
| MuJoCo WebAssembly 版 | Feed | 外部ライブラリなので合わせる側（順応者）。ただし腐敗防止層で包む | MuJoCo の配列名を Feed の外に漏らさない |
| morphjev の用語集 | Play 全体 | 用語の借用（共有カーネルにはしない） | 共通の用語は morphjev を正とし、Play 固有の用語だけ Play の glossary に書く |

## 4. 公開してよい項目の規則（Insight）

- 書き出しデータにあっても、公開しない方針の項目はパネルに出さない（憲法 III）。
- 出す範囲は「候補と選択まで」：候補、選ばれた候補、安全確認で外れた理由を言葉で出し、予測は「高・中・低」の目安にする。予測成功率やしきい値の数字は通さない。
- 数値を「高・中・低」に変える区切りと、外れた理由の言い換えは、003（判断パネル）の仕様で決める。決まっていない項目は「出さない」を既定にする。
- 規則は Insight の中の 1 か所に置き、Stage や画面の部品に散らさない。

## 5. 未決・判断が要る点

- コンテキストの分け方：Stage を独立したコンテキストにせず、画面側（`src/ui/`）の部品として扱う分け方もある。
- 書き出した記録の置き場（サイトのリポジトリにコミットするか、ビルド時に作るか）。
- import の向きを検査する道具。
