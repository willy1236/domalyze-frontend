import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { DashboardApiError, FEATURE_NOT_CONFIGURED_TEXT } from "@/lib/dashboard-api"
import { LoadError } from "./load-error"

const render = (error: unknown) =>
  renderToStaticMarkup(
    <LoadError error={error}>
      請稍後<button type="button">重試</button>
    </LoadError>,
  )

describe("LoadError", () => {
  it("功能未設定時不顯示重試", () => {
    expect(render(new DashboardApiError(503, "feature_not_configured", null, false))).toBe(FEATURE_NOT_CONFIGURED_TEXT)
  })

  it("其他錯誤照常顯示 children", () => {
    expect(render(new DashboardApiError(500, null, null, false))).toContain("重試")
  })
})
