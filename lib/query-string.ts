/** 組出 `?a=1&b=2`；空字串的欄位不帶，全部空白時回空字串 */
export function queryString(params: Record<string, string>): string {
  const search = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== "")).toString()
  return search === "" ? "" : `?${search}`
}
