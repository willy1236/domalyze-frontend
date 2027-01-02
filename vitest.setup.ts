import { afterAll, afterEach } from "vitest"

// node 環境的測試檔用到瀏覽器全域物件時一定要失敗。只靠 ReferenceError 不夠：
// 產品程式有 try/catch 包住 localStorage 等存取，漏標 jsdom 的測試會照樣通過。
if (!("window" in globalThis)) {
  const touched = new Set<string>()
  for (const name of ["window", "document", "localStorage", "sessionStorage", "navigator"]) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get() {
        // 套件自己的環境偵測照原樣回應，只攔專案檔案的存取
        const caller = new Error().stack?.split("\n")[2] ?? ""
        if (/node_modules|node:/.test(caller)) return original?.get ? original.get.call(globalThis) : original?.value
        touched.add(name)
        throw new ReferenceError(`${name} is not defined：這個測試檔第一行要加 // @vitest-environment jsdom`)
      },
    })
  }
  const check = () => {
    if (touched.size === 0) return
    const names = [...touched].join("、")
    touched.clear()
    throw new Error(`node 環境存取了 ${names}：這個測試檔第一行要加 // @vitest-environment jsdom`)
  }
  afterEach(check)
  afterAll(check)
}
