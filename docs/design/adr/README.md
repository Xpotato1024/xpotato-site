---
status: canonical
owner: architecture
last_verified: 2026-11-26
canonical_for:
  - ADR lifecycle index
  - frozen ADR adoption state
---

# Architecture Decision Records

- [ADR-0097: サイト共通の外観でゲーム・ツールのメニューを切り替える](0097-app-navigation-shell.md) — Proposed。1段のヘッダー、専用／サイトの切替、既存の公開境界を維持。

- [ADR-0096: ゲームを独立アプリケーション領域として追加する](0096-games-platform-boundary.md) — Proposed。共通core、固定release、予約route、Organization移管境界。

- [ADR-0094: AIのDraft画像登録に既存GitHub認証を使うCLIを追加する](0094-owner-cli-draft-media.md) — Proposed。既存GitHub CLI認証、Draft媒体だけのAPI入口、source・旧hash・revision照合、実bytes再取得。

- [ADR-0093: 下書きの再開先を固定し、AI原稿と私有画像を同じ制作単位で引き継ぐ](0093-draft-handoff-identity.md) — Proposed。読み込み元branchの継続、固定原稿とassetIdを持つ私有bundle、既存owner認証によるDraft登録と再実行。

- [ADR-0091: 下書き編集と公開・コードCIの分離](0091-draft-editing-ci.md) — Proposed。未公開原稿と正規索引の意味判定、全体生成物検査、公開変更とmainの全体CI。

- [ADR-0087: CMSから編集する比較条件と静的グラフ](0087-cms-comparison-and-static-charts.md) — Proposed。条件ごとの子本文、数値データを保持する静的グラフ、共通描画。

- [ADR-0084: 原文を保持するリッチ編集とCMS専用runtime予算](0084-source-preserving-rich-cms-editor.md) — Accepted 2026-11-18。MDXの部分編集、Lexical／CodeMirror、初期と全graphの独立した予算。
- [ADR-0083: ContentIdで管理する連載と学習順序](0083-managed-series-reading-order.md) — Accepted 2026-11-18。中央registry、公開目次・前後リンク、非公開項目の除外を実装する判断。本番deployの完了記録ではない。

- [ADR-0071: 問い合わせ・解析・コメントの分離](0071-optional-site-services.md)は実装候補。provider設定・有効化・production受入れは別。

- [ADR-0070: Prime専用オフラインPWA](0070-prime-scoped-offline-pwa.md)は実装候補。production受入れは別。

ADRはdecision rationale/historyを保存し、current specificationは`docs/README.md`のSoT Mapからcanonical documentを読む。

## Status semantics

- `proposed`: review中・未採用
- `accepted`: 明示採用済み
- `superseded`: accepted decisionが後続accepted decisionへ置換された履歴
- `rejected`: 検討したが採用しなかったproposal

Accepted decisionの本文をcurrent implementationへ合わせて後書き変更しない。Material decision changeはnew ADR + explicit supersede relationship。

## Frozen baseline adoption

Operator Design Freeze decision: **2026-08-26**。

Adoption authority:

- `../freeze-manifest-2026-08-26.md`
- audited baseline: `f42e490c49bab795e6c15682611564ff0edd841c`
- Clean-room Audit #5: **PASS — P0=0 / P1=0 / P2=0**

The audited ADR files retain their pre-Freeze `status: proposed` bytes to preserve exact audit identity. For ADRs included in the frozen baseline, the Freeze Manifest is the current adoption-status authority。

New post-Freeze ADRs are **not** accepted by this manifest and must follow their own lifecycle。

## Records

### Accepted by 2026-08-26 Design Freeze

- `0001-static-first-astro-and-cloudflare-static-assets.md`
- `0002-react-only-for-interactive-islands.md`
- `0003-tailwind4-and-css-design-tokens.md`
- `0004-documentation-sot-and-legacy-separation.md`
- `0005-node-build-authoring-not-production-runtime.md`
- `0006-no-client-router-by-default.md`
- `0007-csp-compatible-static-client-code.md`
- `0008-normalize-source-media-and-optimize-delivery.md`
- `0009-cache-by-artifact-identity.md`
- `0010-ai-first-article-job.md`
- `0011-generated-hero-is-non-evidence.md`
- `0012-greenfield-vnext-and-git-legacy-archive.md`
- `0013-npm-workspaces-separate-site-and-authoring-toolchain.md`
- `0014-r2-first-content-media.md`
- `0015-publish-content-media-only-after-human-approval.md`
- `0017-isolate-technical-example-execution.md`
- `0018-protect-r2-media-before-repository-export.md`
- `0019-git-driven-cloudflare-control-plane.md`
- `0020-separate-indefinitely-locked-protected-media-bucket.md`
- `0021-minisearch-with-deterministic-japanese-tokenizer.md`
- `0022-store-private-canonical-media-not-raw-originals.md`
- `0023-stable-content-id-separate-from-route.md`
- `0024-ephemeral-article-job-with-durable-compact-lineage.md`
- `0025-clean-room-phase-gate-and-design-lifecycle.md`
- `0026-explicit-external-ai-input-admission.md`
- `0027-portable-mdx-and-managed-content-registries.md`

### Accepted after 2026-08-26 Design Freeze

Acceptance authority:

- ADR-0028/0029: `../amendment-acceptance-2026-08-29.md`
- ADR-0030: `../amendment-acceptance-adr-0030-2026-08-29.md`
- ADR-0031: `../amendment-acceptance-adr-0031-2026-09-04.md`
- ADR-0032: `../amendment-acceptance-adr-0032-2026-09-24.md`

The exact clean-room audited proposal bytes are retained; the acceptance records + `../../architecture/design-status.md` define their accepted lifecycle state。

- `0028-legacy-build-reproduction-equivalence.md` — **Accepted 2026-08-29**。
- `0029-legacy-unresolved-migration-evidence.md` — **Accepted 2026-08-29**。
- `0030-astro-react-island-uid-equivalence.md` — **Accepted 2026-08-29** after fresh design audit `PASS — P0=0 / P1=0 / P2=1`; the P2 was unrelated lifecycle wording drift and does not expand the accepted variance boundary。
- `0031-ranked-prefix-boundary-tie-equivalence.md` — **Accepted 2026-09-04** after fresh clean-room re-audit of exact revision `a865018ea08463877356b3ee60f2d1e9a23ed8f1` (**PASS — P0=0 / P1=0 / P2=0**) and explicit operator acceptance。
- `0032-vnext-production-artifact-determinism.md` — **Accepted 2026-09-24** after exact candidate `7686abd360c46775c4e9fbef7e3209af8ba43c63` passed fresh read-only audit **P0=0 / P1=0 / P2=0** and cross-path/cross-platform final artifact determinism proof。Acceptance does not authorize production deploy or provider mutation。

- [0033-build-once-risk-scoped-delivery.md](0033-build-once-risk-scoped-delivery.md) — Accepted 2026-09-25; [acceptance](../amendment-acceptance-adr-0033-2026-09-25.md)。Implementation PENDING。旧execution contractは実装移行完了まで維持。

### Accepted frontend visual decisions

- [0034-editorial-identity-and-photo-led-home.md](0034-editorial-identity-and-photo-led-home.md) — Accepted 2026-10-04。視覚比較で選択したブランド・字体・全幅写真と2行のホーム構成。実装merge、メディア公開、provider/deployの認可とは別。凍結済みarchitectureの契約を変更しない。

- [0035-content-led-fixed-pages-and-manual-revisions.md](0035-content-led-fixed-pages-and-manual-revisions.md) — Accepted 2026-10-05。固定ページ、Articles表示名、教育資料ハブ、fixture除外と移行証跡を保つ手動改訂。

### Proposed after 2026-08-26 Design Freeze

- [0064-content-and-publication-workflows.md](0064-content-and-publication-workflows.md) — Proposed。既存の4編集経路、共通公開manifest、実artifact結合検査、配備/確認状態の分離。Draft実装で、本番適用の認可ではない。

- [0046-runtime-finite-read-and-one-shot-evidence.md](0046-runtime-finite-read-and-one-shot-evidence.md) — Proposed。runtime本人認可・有限read・manual-only証拠保存の採用前候補。実dispatch/storage/公開/deploy認可はない。

### Rejected

- `0016-pagefind-extended-for-static-search.md` — **Rejected**; replaced by accepted ADR-0021 at Freeze。

## Post-Freeze changes

- [ADR-0059: Articlesの自動発行・不変ID URL](0059-immutable-article-url.md) — 本人採用2026-10-30。PR123で実装・検証する。merge・記事公開・deployは別の認可。

A material change to an accepted ADR decision requires a new ADR or explicit superseding ADR, affected SoT updates, clean-room review, and operator acceptance according to `../../architecture/design-status.md`。

## 現在のフロントエンドのレビュー入口

[ビジュアルデザイン仕様書](../visual-design-reference.md)に実装値と採用状態を集約しています。[ADR 0041](0041-primary-cta-and-responsive-search.md)は、ユーザーが選んだA・16px角丸と、画面幅に応じた検索・メニューの実装判断を記録します。凍結済みのアーキテクチャ承認や本番公開の状態を変更する入口ではありません。

- [ADR 0042：読む機能と最終成果物の品質検査](0042-reading-quality-and-final-artifact-checks.md)：2026-10-06の追加実装方針。段階・採否と公開境界。

- [ADR-0049: 手書きMarkdownの非公開下書きpreview](0049-private-markdown-draft-preview.md) — A2実装判断。正式candidate/provider gateの変更なし。

- [ADR-0053: 画像と完全候補の私的工程](0053-private-visual-candidate.md) — Proposed。A4の決定的画像・独立監査・共有Astro preview。本人承認・provider保存・exportは別工程。

- [ADR-0054: 承認・保存・exportのmock境界](0054-mock-publication-export.md) — Proposed。本人laneとsimulation、read-back復旧、compact export。実provider/公開の認可なし。

- [ADR-0060: Article runtimeのtransport sidecar](0060-article-runtime-transport-sidecars.md) — Proposed。ローカル契約実装と正式job/live activationを分離。人間記録・実provider/保存の認可は追加しない。

- [ADR-0061: 移管済みPrimeの本文編集候補](0061-preserved-prime-editorial-candidates.md) — Proposed。移管原文を保持したexact本文候補のレビュー。公開承認や任意編集の許可は追加しない。

- [ADR-0065: 使用中の作業コードの所有と配置](0065-working-tool-ownership.md) — PR140に依存する開発変更。writerと検証、定常作業と履歴を分け、公開挙動を維持。

- [ADR-0066: 再現可能なコピーと公開移行の分離](0066-reproducible-repository-copy-retirement.md) — PR141の契約改訂。正確な旧text/configと履歴vendorを固定Gitで復元し、実media復旧・cutoverの受入れは維持。

- [ADR-0068: 日常のメモを共通コンテンツ基盤で扱う](0068-casual-memos-on-shared-content.md) — Proposed。表示・下書き・任意コメントの実装候補。公開・配信受入れではない。

- [ADR-0072: ホームの更新ストリップ](0072-home-update-activity.md) — Proposed。JSTの閲覧時計、静的fallback、記録日の限界、段階2への共通モデル。

- [ADR-0073: 動く記事図版を共通メディア経路で扱う](0073-bounded-animated-article-media.md) — Proposed。全表示区間の同値検査、独立した静止 poster、共通表示、既存の保存境界を保つ追加 profile。

- [ADR-0075: レビュー用の画像登録を記事採用から分離](0075-review-media-registration.md) — Proposed。保護mainの媒体専用modeを追加し、記事別admission/preimageは後段exportに維持。実保存・merge/deployは別の認可。

- [ADR-0076: 公開記事の付与タグをすべてリンクする](0076-assigned-blog-tag-links.md) — Proposed。既存IDとSEO方針を保持し、タグ一覧の欠落をbuildで検出する。

- [ADR-0077: ツールリリース元とSite CIの検証責務](0077-tool-release-validation-ownership.md) — Proposed。製品matrixを配布元へ置き、Siteは固定成果物とホスト接続を検査する。

- [ADR-0078: 一貫制作の2入口と静的技術ビジュアル](0078-content-production-and-static-technical-visuals.md) — 実装候補。本文・公開権限・本番配信は変更しない。

- [ADR-0085: 執筆画面の分離と明示的なブロックグループ](0085-writing-workspace-and-explicit-groups.md) — 実装候補。モバイルの操作配置、MDXに残すグループ、透過的な公開描画。

- [ADR-0086: CMSの作業開始と記事に依存しない管理](0086-cms-workflow-and-independent-registries.md) — 実装候補。新規・改稿・下書きの入口、編集前のブランチ選択、原稿なしの分類・連載管理、caretの可視化と安全な添削表示。

- [ADR-0088: 実験グラフの近似曲線とCSV取り込み](0088-experimental-charts-and-csv.md) — 実装候補。測定値と推定の分離、限定した近似方法、計算済み曲線、列を確認して取り込むCSVと共有静的描画。

- [ADR-0089: 理論式からの曲線と軸の範囲・余白](0089-chart-formulas-and-axis-ranges.md) — 実装候補。編集できる理論式、限定した計算、軸ごとの自動余白・固定端とデータを保持する表示範囲。
