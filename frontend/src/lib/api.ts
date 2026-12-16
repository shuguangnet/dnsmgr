export interface ApiResult<T = any> {
  code: number
  msg?: string
  data?: T
  url?: string
  [key: string]: any
}

export interface TableResponse<T = any> {
  total: number
  rows: T[]
  code?: number
  msg?: string
}

function appendFormValue(params: URLSearchParams, key: string, value: any) {
  if (value === undefined || value === null) return
  if (Array.isArray(value)) {
    value.forEach((v, idx) => {
      if (v !== undefined && v !== null) {
        if (typeof v === "object") {
          Object.entries(v).forEach(([k, sub]) => appendFormValue(params, `${key}[${idx}][${k}]`, sub))
        } else {
          params.append(`${key}[]`, String(v))
        }
      }
    })
  } else if (typeof value === "object") {
    Object.entries(value).forEach(([k, v]) => appendFormValue(params, `${key}[${k}]`, v))
  } else if (typeof value === "boolean") {
    params.append(key, value ? "1" : "0")
  } else {
    params.append(key, String(value))
  }
}

type MutationListener = () => void
const mutationListeners = new Set<MutationListener>()
export function onApiMutation(fn: MutationListener) {
  mutationListeners.add(fn)
  return () => {
    mutationListeners.delete(fn)
  }
}

function isReadOnlyEndpoint(url: string, data?: Record<string, any>): boolean {
  if (
    url.includes("/data") ||
    url.includes("/quicksearch") ||
    url.includes("/list") ||
    url.includes("/diff") ||
    url.includes("/preview") ||
    url.includes("/check") ||
    url.includes("/nscheck") ||
    url.includes("/get")
  ) {
    return true
  }
  if (url === "/" && data?.do === "stat") return true
  return false
}

export async function postForm<T = any>(url: string, data: Record<string, any> = {}): Promise<ApiResult<T>> {
  const body = new URLSearchParams()
  Object.entries(data).forEach(([k, v]) => appendFormValue(body, k, v))

  const res = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
      Accept: "application/json, text/javascript, */*; q=0.01",
    },
    body: body.toString(),
  })

  if (res.status === 401) {
    window.location.href = "/login"
    return { code: -1, msg: "未登录，请重新登录" }
  }

  const text = await res.text()
  try {
    const parsed = JSON.parse(text)
    if (parsed && parsed.code === 0 && !isReadOnlyEndpoint(url, data)) {
      mutationListeners.forEach((fn) => fn())
    }
    return parsed
  } catch {
    return {
      code: res.ok ? 0 : -1,
      msg: text ? text.slice(0, 200) : `请求失败 (HTTP ${res.status})`,
    }
  }
}

export async function postJson<T = any>(url: string, data: any = {}): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
      Accept: "application/json",
    },
    body: JSON.stringify(data),
  })

  if (res.status === 401) {
    window.location.href = "/login"
    return { code: -1, msg: "未登录，请重新登录" }
  }

  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return { code: res.ok ? 0 : -1, msg: text.slice(0, 200) || `HTTP ${res.status}` }
  }
}

export async function getJson<T = any>(url: string): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method: "GET",
    credentials: "same-origin",
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      Accept: "application/json, text/javascript, */*; q=0.01",
    },
  })

  if (res.status === 401) {
    window.location.href = "/login"
    return { code: -1, msg: "未登录，请重新登录" }
  }

  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return { code: res.ok ? 0 : -1, msg: text.slice(0, 200) || `HTTP ${res.status}` }
  }
}

export async function postTable<T = any>(url: string, params: Record<string, any> = {}): Promise<TableResponse<T>> {
  const res = await postForm<any>(url, params)
  if (Array.isArray(res)) {
    return { total: res.length, rows: res, code: 0 }
  }
  if (Array.isArray(res.rows)) {
    return { total: Number(res.total ?? res.rows.length), rows: res.rows, code: 0 }
  }
  if (res.data && Array.isArray(res.data.rows)) {
    return { total: Number(res.data.total ?? res.data.rows.length), rows: res.data.rows, code: 0 }
  }
  if (res.code !== undefined && res.code !== 0) {
    return { total: 0, rows: [], code: res.code, msg: res.msg || "加载失败" }
  }
  return { total: 0, rows: [], code: 0 }
}

export interface SpaPayload {
  page: string
  path: string
  title?: string
  props: Record<string, any>
  shared: {
    islogin: boolean
    user: {
      id?: number
      username?: string
      type?: "user" | "domain"
      level?: number
      regtime?: string
      totp_open?: number
      permission?: string[]
      domain_id?: number
    } | null
    is_sqlite: boolean
    version?: string
    root_path?: string
    site_url?: string
  }
}

export async function fetchSpaPage(url: string): Promise<{ redirect?: string; payload?: SpaPayload }> {
  const res = await fetch(url, {
    method: "GET",
    credentials: "same-origin",
    headers: {
      "X-SPA-Data": "1",
      Accept: "application/json",
    },
  })

  if (res.redirected && res.url) {
    const target = new URL(res.url, window.location.origin)
    if (res.headers.get("X-SPA-Response") !== "1") {
      return { redirect: target.pathname + target.search }
    }
  }

  if (res.status === 401) {
    return { redirect: "/login" }
  }

  const contentType = res.headers.get("content-type") || ""
  if (!contentType.includes("application/json")) {
    return { redirect: url }
  }

  const data = await res.json()
  if (data && data.page && data.props !== undefined) {
    return { payload: data as SpaPayload }
  }
  return { redirect: url }
}
