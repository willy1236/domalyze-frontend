import { FEATURE_NOT_CONFIGURED_TEXT, isFeatureNotConfigured } from "@/lib/dashboard-api"

/** 載入失敗的訊息：功能未設定時換成固定說明（連同重試入口一起拿掉），其他錯誤顯示 children */
export function LoadError({ error, children }: { error: unknown; children: React.ReactNode }) {
  return <>{isFeatureNotConfigured(error) ? FEATURE_NOT_CONFIGURED_TEXT : children}</>
}
