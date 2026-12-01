# xpotato-site 移管前チェック
位置づけ: Issue #260 の提案資料。現行の配信・編集手順を置き換えない。
対象: `Xpotato1024/xpotato-site` → `xpotato-site/xpotato-site`
作業台: [移管 Issue #260](https://github.com/Xpotato1024/xpotato-site/issues/260)
判定: **現行コードのままの移管は不可**。以下のコード確認のみ実施。管理画面の変更、移管、マージ、デプロイは未実施。

## 判定表

| 項目 | 現状 | 移管判定 |
|---|---|---|
| リポジトリ ID / default branch / HEAD / Releases | 要スナップショット | 前後で同一 ID、main の同一 SHA、保全対象のタグとアセットが同一 |
| 移管先と権限 | 実行者権限・同名衝突・移管先制限は未確認 | 移管先に同名衝突なし。移管先管理者とリポジトリ作成権限を確認。変更後も個人の管理権限を確認 |
| main CI / 成果物 | 新 owner では未検証 | CI を同一 SHA で起動し、成果物の SHA と由来が期待値に一致。旧成果物は旧 owner の由来のまま |
| 本番デプロイ | **不合格**: 旧 owner が必須 | 新 owner で既存の制限が働く。旧/新移行期間に認める範囲を明示し、無関係 repo、非 main、権限外 actor、再実行、未承認境界は拒否。人間 actor は `Xpotato1024` のまま |
| 監視 / readback | 旧 slug 参照あり、移管後未検証 | 実サイトの readback と GitHub 上の対象成果物・run が一致し、デプロイを起動しない |
| CMS / GitHub App | **不合格**: CMS は旧 repo、GitHub の 3xx を拒否 | 対象は移管後の 1 repo・正しい account/installation。既存非公開下書きが見え、非公開の検証用下書きが保存・再読込できる |
| Cloudflare / Worker / R2 | 実配備未確認 | 本番ドメイン、routes、Access、production と editor API の分離、bindings と既存 R2 下書きの疎通が変わらない。CMS の repo と GitHub App は両方正しく切替 |
| Codex Cloud / org skills | 移管後 repo と skills の参照は未確認 | 開発環境で移管後 repo を選択でき、必要な skills を独立したリポジトリから参照できる。CMS App を Codex とは別に確認 |

## 最初に直すコード

- `.github/workflows/deploy-site.yml:46–48`、`ops/deployment/manual-deployment-workflow-policy.mjs` と `manual-deployment-readiness.mjs`: repo 名の変更と人間 actor の維持を別の検証条件として扱う。
- `ops/deployment/deployment-policy.mjs`、`readback-only-workflow-policy.mjs`、`readback-only-evidence.mjs`、`monitoring/site-monitor-*.mjs`、`ops/ci/ci-hosted-gate.mjs`: 現行 repo の運用参照と、過去に生成した証跡の出所の区別。後者の書き換え禁止。
- `apps/editor-api/wrangler.jsonc` の `EDITOR_REPOSITORY`、`packages/editor-core/src/git.ts`、`apps/editor/src/data/api.ts`、`apps/editor/src/features/git/useGitWorkspace.ts`、`ops/deployment/editor-setup/config.ts`: Worker、フロントエンド、設定診断の古い repo 参照を一緒に点検。`docs/operations/editor-connection.md` に単一 repo 選択・3xx 拒否の仕様あり。
- `ops/build/release-package-cli.ts`、`ops/media/publication/media-publication.ts`、`packages/article-pipeline/src/draft-job.ts`、`config/browser-tools/public-admissions.json`: 参照が現在の運用先か固定済みの由来・vendor pin かを都度分類。包括置換しない。

## 読み取り専用チェックの例（管理権限がなければ未確認と記録）

```sh
OLD=Xpotato1024/xpotato-site
NEW=xpotato-site/xpotato-site
REPO="$OLD"  # 移管後は "$NEW" に切り替える
gh api "repos/$REPO" --jq '{id,node_id,full_name,default_branch,visibility,permissions}'
gh api "repos/$REPO/branches/main" --jq '{sha:.commit.sha,protected}'
gh api "repos/$REPO/releases" --paginate --jq '.[] | {id,tag_name,assets:[.assets[]|{id,name,size}]}'
gh api "repos/$REPO/environments" --jq '.environments[]|.name'
gh api "repos/$REPO/rulesets" --paginate --jq '.[]|{id,name,enforcement,target}'
gh api "repos/$REPO/actions/secrets" --jq '.secrets[]|.name'
gh api "repos/$REPO/actions/variables" --jq '.variables[]|.name'
gh api "repos/$REPO/environments/site-production/secrets" --jq '.secrets[]|.name'
gh api "repos/$REPO/environments/site-production/variables" --jq '.variables[]|.name'
gh api "repos/$REPO/hooks" --jq '.[]|{id,name,active,events}'
gh workflow list -R "$REPO"
gh run list -R "$REPO" --branch main --limit 5
# ユーザー権限や visibility による 404 を「存在しない」と判断しない。
git grep -in -e 'xpotato1024/xpotato-site' -e EDITOR_REPOSITORY -e github.repository
```

リポジトリの情報取得は、旧 URL のリダイレクトではなく **新 URL の `full_name` + 同一 repo ID** で成功を判断する。権限・環境の名前を確認するだけで、secret 値・Webhook 設定本文・非公開下書き本文は出力しない。組織側の GitHub App 選択、Cloudflare の OIDC/Access 条件、外部 CI は管理画面で読む。Codex Connector と編集用 GitHub App は別々に確認する。

## 切替順

1. 上記の事前スナップショットを採取し、移管先権限・同名衝突と独立した GitHub App の再選択手順を確定。CMS の非公開下書きと読み取り専用サイト疎通を保全。
2. 非本番ブランチで preflight PR を作る。変更対象は移管時の運用参照に限定し、間違った repo/actor の拒否、main/再実行/承認条件、旧成果物の再検証、CMS の環境不一致拒否をテスト。ユーザーの判断を経て本番用 main の前提を確定。新 owner 専用の設定は先に別環境で準備しても、旧 owner の編集経路を先につぶさない。
3. 上表の未確認事項を潰してから **リポジトリ移管だけ** 実施。既存 URL・公開 Worker とデプロイ設定をむやみに変更しない。「同じ名前の新 repo 作成」は代替策にしない。
4. 新 URL の ID/HEAD/Release、権限、main CI、artifact、readback を確認。権限変更が必要な場合は明示的な承認の範囲で Codex Connector / CMS App の repo 選択を設定。既存下書き読取と private での新規下書き round-trip を確認。
5. 判定表が揃っても移管成功と本番デプロイ承認は別。異常時は公開済み Worker とデータを保持し、不合格の経路からは書かない。移管を戻す判断は組織ルール・権限・同名衝突を再確認して別途行う。

## 前後スナップショットの機械比較

同時作業による main 更新を避けた検証タイミングで、前後それぞれで取得する。jq は出力整形にのみ使用する。取得コマンドに失敗した場合は欠測を空配列扱いせず、スナップショットを無効とする。

```sh
# 上記の REPO に対して実行。移管前は FILE=before.json、移管後は FILE=after.json。
snapshot() (
  set -e
  repo_json=$(gh api "repos/$REPO" --jq '{id,full_name,default_branch,visibility,owner_id:.owner.id}')
  main_json=$(gh api "repos/$REPO/branches/main" --jq '{sha:.commit.sha,protected}')
  release_pages=$(gh api "repos/$REPO/releases" --paginate --slurp)
  release_json=$(printf '%s\n' "$release_pages" |
    jq -ce '[.[][] | {id,tag_name,assets:[.assets[]|{id,name,size}]}]')
  jq -n --argjson repo "$repo_json" --argjson main "$main_json" \
    --argjson releases "$release_json" '{repo:$repo,main:$main,releases:$releases}' > "$FILE"
)
snapshot
python3 ops/deployment/verify-transfer-receipt.py before.json after.json
```

比較スクリプトはネットワークに接続しない。履歴を付け替えた同名 repo や main の保護消失も不合格とする。ルールの実際の適用、成果物の中身の SHA、実配備やサービスの疎通は別に確認する。

## 接続先と過去の証跡を分ける方針

「消す」のではなく、変更されにくい ID、環境の接続設定、過去の記録を分ける。デプロイ権限を、呼び出し側の自由な入力や API の文字列ヘッダーだけで決めない。

- **Actions の権限境界:** 管理下のポリシーに対象 GitHub repository ID と承認済み所有者アカウントの actor ID を固定し、GitHub の実行コンテキストの `github.repository_id` と `github.actor_id` を照合する。ID 値は GitHub から取得して確認する。イベント `workflow_dispatch`、`refs/heads/main`、初回実行、保護環境・承認・復旧条件は従来どおり。`github.triggering_actor` には同等の ID コンテキストを前提とせず、現行の user 名照合と初回条件を残す。再実行が元の actor の権限で動くことを前提に、再実行の拒否を明示する。リポジトリを複製して名前だけ一致させても通らない。許可 ID の変更は専用レビューを経る。表示名と URL は接続先として保持しても、権限の根拠にはしない。
- **CMS の環境契約:** 実配備単位で期待 repo ID・完全な owner/name、GitHub App ID と選択済 installation ID/対象 owner を明示し、設定不一致は起動・write を拒否する。GitHub API の `3xx` 拒否を維持。デプロイ済みの旧 frontend が送る repo 名を権限として扱わない。Worker が検証済みの接続先を返し、食い違った frontend には、更新を促すが書込再試行は自動で行わない。空設定時の旧 repo フォールバックは、本番では接続エラーに置換する。
- **成果物の互換性:** 今後の artifact manifest には実行時 repo ID と作成時 owner/name、commit/run、必要なハッシュを別フィールドで保存。既存 manifest、attestation、release asset/checksum は現状のまま保存し、新 owner に書き換えない。旧・新両形式を読む際は、旧形式は旧 owner と既存の信頼済み証跡に限定、新形式は repo ID と作成時の slug/commit/run の一致を検証する。新 owner の名前を旧 release manifest に一括置換するとバイト列・digest・署名が変わる。以後の release との混在は旧 artifact の readback と新 artifact の dry-run を両方通して確かめる。
- **切替リハーサル:** 本番 Cloudflare トークンと本番デプロイ環境へアクセスしない stage/dry-run。旧/新 slug + 同一 ID、別 ID + 同名、別 actor・再実行、古い frontend + 新 Worker、旧 Worker + 新 frontend、CMS App 未選択・owner/installation 不一致、API redirect、draft の既存参照と非公開保存を試験。移管前後の短い混在期間に安全に動かせない組み合わせは、誤った repo への書込より fail-closed を優先する。互換期間と旧参照を除く条件を明記する。

## この PR の実装範囲と切替条件

- デプロイ・監視の入口は repository / owner / actor の ID を照合する。ただし、旧成果物と監視証跡の互換性が揃うまで、新 org からの本番実行は許可しない。
- CMS の OWNER_GITHUB_ID はログインできる本人の ID。別の EDITOR_INSTALLATION_ACCOUNT_ID は GitHub App の設置先、EDITOR_REPOSITORY_ID は既存 repo の不変 ID。設置先が変わると旧 Cookie は使わず、GitHub App の対象を照合し直す。R2 下書き・ContentId・Worker ルート・本番配信設定には手を加えない。
- CMS の配備設定は、対象 checkout と採用済み Xpotato-Server の対象 repo が一致しない限り生成しない。組織用の Server 構成、GitHub App の対象 1 repo、ステージ環境での下書きの再読込・書込確認が必要。
- CI の成果物生成前ゲートは実行元の ID と GitHub API が返す repo / owner / run / commit を照合する。古い slug への自動リダイレクトは成功として扱わない。古い成果物の署名・台帳の URL と発行時の slug は移管後もそのまま保持する。
