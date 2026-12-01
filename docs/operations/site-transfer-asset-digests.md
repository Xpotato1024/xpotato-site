# サイト移管前後のリリース資産 digest 照合

対象リポジトリは `Xpotato1024/xpotato-site`、候補の基点は `main` の `480229efbc1b040297efe1e22f1df43037051be8`。未マージの #265 によるリポジトリ識別情報とリリース情報の照合を補い、各資産の記録済み SHA-256 digest を比較する独立したオフライン検証候補です。

## 実行方法

Node.js LTS の標準機能だけを使います。リポジトリのルートで、ローカルディスク上の UTF-8 の通常ファイルを指定します。入力には `.json` 拡張子を使い、ネットワークマウントや共有先へのリンクは使用しません。

```text
node ops/deployment/audit-transfer-asset-digests.mjs baseline before.json
node ops/deployment/audit-transfer-asset-digests.mjs compare before.json after.json
node --test ops/deployment/audit-transfer-asset-digests.test.mjs
```

`baseline` は移管元の必須項目を検証し、リリース件数と資産件数を表示します。移管結果は未判定です。`compare` は移管元と移管先の条件をそれぞれ検証し、両方の記録に含まれる `main` の SHA、リリース、資産を照合します。前後で一致させる SHA は各時点の `main.sha` です。

| 終了値 | 読み方 |
| --- | --- |
| `0` | 指定したモードの確認が成立。標準出力に確認範囲と件数を表示。 |
| `1` | 確認保留。読み取り・入力・対象条件の問題と、有効な記録間の差異を別の文言で標準エラーに表示。移管の成否は未判定。 |
| `2` | コマンド名または引数の個数が不正。標準エラーに両方の用法を表示。 |

## 入力の作り方と照合範囲

`before.json` と `after.json` は各時点で独立に採取した記録を使い、元の記録を保存してください。各ファイルには次の例に示す項目だけを含めます。**これは合成した移管元の例です。** リポジトリ識別情報は指定値で、ヘッド・リリース・資産の値は架空です。

```json
{
  "repo": {
    "id": 1179212752,
    "full_name": "Xpotato1024/xpotato-site",
    "owner_id": 190472511,
    "default_branch": "main",
    "visibility": "public"
  },
  "main": {"sha": "1111111111111111111111111111111111111111", "protected": true},
  "releases": [
    {"id": 11, "tag_name": "v1-example", "assets": [
      {"id": 71, "name": "example.bin", "size": 8, "digest": "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}
    ]}
  ]
}
```

- 移管元は `Xpotato1024/xpotato-site` と所有者 ID `190472511`、移管先は `xpotato-site/xpotato-site` と所有者 ID `362107190` の組を厳密に照合します。両方でリポジトリ ID `1179212752`、既定ブランチ `main`、可視性 `public`、真偽値 `protected: true` が必要です。
- `main.sha` は小文字の16進数40桁です。リリース ID とタグの対応、および資産 ID ごとの親リリース ID、名前、バイト数、digest が一致することを確認します。配列の順序は自由です。タグと名前は大文字・小文字を含めてそのまま比較します。
- リリース ID と資産 ID は正の安全整数です。リリース ID とタグはそれぞれ記録内で一意、資産 ID は全リリースを通じて一意、資産名は同一リリース内で一意とします。`size` は 0 から `9007199254740991` までの安全整数、`digest` は `sha256:` に続く小文字の16進数64桁です。タグと名前は空白だけの値と制御文字を除き、UTF-16 で各1024コード単位までです。
- 各ファイルは最大2 MiB、リリースは最大4096件、資産は合計最大16384件です。すべてのリリースに `assets` 配列が必要です。個別の空配列は許容しますが、記録全体で少なくとも1件の資産が必要です。欠落や不明値の補完は行いません。

## 結果の扱い

一致が示すのは、入力に記録されたメタデータの継続性までです。採取元の真正性や一覧の網羅性、資産ファイル本体の再ハッシュ、ブランチ保護の動作試験、CMS・App・Workers・R2・デプロイの状態は確認範囲外です。この結果にインストール・移管・本番操作を承認する効力はありません。

CLI は指定されたファイルを読み取り専用で開きます。メタデータ収集、外部通信、認証情報・設定の取得、CI 起動、ファイル更新は行いません。`verifyBaseline(snapshot)` と `compareSnapshots(before, after)` は成功時に `{ releaseCount, assetCount }` を返し、確認保留時は入力値を含まない例外を送出します。

Windows の Node.js で単体テスト 49 件を実行しました。実際の移管元から取得したリリース 5 件、資産 8 件で baseline が成立しました。移管先は存在しないため、前後比較の成功・失敗は合成記録でのみ確認しています。
