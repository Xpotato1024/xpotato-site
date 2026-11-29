export const errorLabel = (message: string) =>
  (
    ({
      GIT_CONFLICT: "Gitの版が変わりました。「ブランチを同期」で再取得してください。",
      GIT_DRAFT_CHANGED: "原稿が切り替わりました。対象の原稿で操作し直してください。",
      GIT_CONTENT_CONFLICT: "本文が競合しています。比較して解決してください。",
      GIT_REGISTRY_CONFLICT: "分類・連載が競合しています。比較して解決してください。",
      GIT_SOURCE_IDENTITY_CHANGED:
        "Gitの原稿が削除・変更されました。バックアップを取得してください。",
      PR_NOT_DRAFT: "このブランチにはレビュー中のPRがあります。既存PRを確認してください。",
      AUTH_REQUIRED: "GitHubへの接続が必要です。",
      AUTH_EXPIRED: "接続の有効期限が切れました。ローカルの下書きを保持したまま再接続できます。",
      AUTH_NOT_CONFIGURED:
        "GitHub Appの接続設定はまだ有効になっていません。ローカル編集・MDX書き出しを利用できます。",
      API_NOT_AVAILABLE: "同期APIに接続できません。編集内容はこの端末に保存できます。",
      HEIC_CONVERSION_REQUIRED:
        "この端末ではHEICを変換できません。原本は削除していません。対応する端末または専用の媒体変換コマンドで変換してください。",
      MEDIA_BYTES_LIMIT:
        "最適化後の保存上限を超えています。文字や動きを無断で削らず、縮小・構成変更または例外の確認が必要です。",
      INPUT_BYTES_LIMIT: "取り込み元は24 MiB以下にしてください。",
      DRAFT_QUOTA_EXCEEDED: "下書き画像の容量上限に達しました。既存の画像は保持されています。",
      EDITOR_CONTRACT_VERSION_UNSUPPORTED:
        "このブランチの編集契約に対応していません。対応版のCMSで開いてください。",
    }) as Record<string, string>
  )[message] ?? message;
