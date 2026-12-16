import * as React from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { NativeSelect } from "@/components/ui/select"

export interface SchemaField {
  name: string
  type: "input" | "textarea" | "select" | "radio" | "checkbox" | "checkboxes" | string
  value?: any
  placeholder?: string
  required?: boolean
  disabled?: boolean
  note?: string
  show?: string
  options?: any
}

export function evalSchemaShow(expr: string | undefined, values: Record<string, any>): boolean {
  if (!expr) return true
  const trimmed = String(expr).trim()
  if (!trimmed) return true
  // Support "a=1,2" or "a!=1" or "a==1"
  const neq = trimmed.match(/^([a-zA-Z0-9_]+)!=(.+)$/)
  if (neq) {
    const cur = String(values[neq[1]] ?? "")
    const list = neq[2].split(",").map((s) => s.trim())
    return !list.includes(cur)
  }
  const eq = trimmed.match(/^([a-zA-Z0-9_]+)==?(.+)$/)
  if (eq) {
    const cur = String(values[eq[1]] ?? "")
    const list = eq[2].split(",").map((s) => s.trim())
    return list.includes(cur)
  }
  return Boolean(values[trimmed])
}

export function initSchemaValues(
  inputs: Record<string, SchemaField> | undefined,
  existing?: Record<string, any> | null
): Record<string, any> {
  const out: Record<string, any> = {}
  if (!inputs) return out
  Object.entries(inputs).forEach(([key, field]) => {
    if (existing && existing[key] !== undefined) {
      out[key] = existing[key]
    } else if (field.value !== undefined) {
      out[key] = field.value
    } else if (field.type === "checkbox") {
      out[key] = false
    } else if (field.type === "checkboxes") {
      out[key] = []
    } else if (field.type === "radio" && field.options) {
      const firstKey = Object.keys(field.options)[0]
      out[key] = firstKey ?? ""
    } else if (field.type === "select" && field.options) {
      if (Array.isArray(field.options)) {
        out[key] = field.options[0]?.value ?? ""
      } else {
        out[key] = Object.keys(field.options)[0] ?? ""
      }
    } else {
      out[key] = ""
    }
  })
  return out
}

interface DynamicSchemaFieldsProps {
  inputs: Record<string, SchemaField>
  values: Record<string, any>
  onChange: (next: Record<string, any>) => void
}

export function DynamicSchemaFields({ inputs, values, onChange }: DynamicSchemaFieldsProps) {
  const setVal = (key: string, val: any) => {
    onChange({ ...values, [key]: val })
  }

  return (
    <div className="space-y-4">
      {Object.entries(inputs || {}).map(([key, item]) => {
        if (!evalSchemaShow(item.show, values)) return null
        const val = values[key]

        return (
          <div key={key} className="space-y-1.5">
            {item.type !== "checkbox" && (
              <Label className="text-sm">
                {item.name}
                {item.required && <span className="text-destructive">*</span>}
              </Label>
            )}

            {item.type === "input" && (
              <Input
                value={val ?? ""}
                onChange={(e) => setVal(key, e.target.value)}
                placeholder={item.placeholder || ""}
                disabled={item.disabled}
              />
            )}

            {item.type === "textarea" && (
              <Textarea
                rows={4}
                value={val ?? ""}
                onChange={(e) => setVal(key, e.target.value)}
                placeholder={item.placeholder || ""}
                disabled={item.disabled}
                className="font-mono text-xs"
              />
            )}

            {item.type === "select" && (
              <NativeSelect
                value={String(val ?? "")}
                onChange={(e) => setVal(key, e.target.value)}
                disabled={item.disabled}
              >
                {Array.isArray(item.options)
                  ? item.options.map((opt: any) => (
                      <option key={String(opt.value)} value={String(opt.value)}>
                        {opt.label ?? opt.name ?? opt.value}
                      </option>
                    ))
                  : Object.entries(item.options || {}).map(([ov, ol]) => (
                      <option key={ov} value={ov}>
                        {String(ol)}
                      </option>
                    ))}
              </NativeSelect>
            )}

            {item.type === "radio" && (
              <div className="flex flex-wrap gap-4 pt-1">
                {Object.entries(item.options || {}).map(([ov, ol]) => (
                  <label key={ov} className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="radio"
                      name={`schema_${key}`}
                      value={ov}
                      checked={String(val ?? "") === String(ov)}
                      onChange={() => setVal(key, ov)}
                      disabled={item.disabled}
                    />
                    <span>{String(ol)}</span>
                  </label>
                ))}
              </div>
            )}

            {item.type === "checkbox" && (
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer pt-1">
                <Checkbox
                  checked={Boolean(val && val !== "0" && val !== 0)}
                  onCheckedChange={(c) => setVal(key, Boolean(c))}
                  disabled={item.disabled}
                />
                <span>{item.name}</span>
              </label>
            )}

            {item.type === "checkboxes" && (
              <div className="flex flex-wrap gap-3 pt-1">
                {Object.entries(item.options || {}).map(([ov, ol]) => {
                  const arr: string[] = Array.isArray(val) ? val.map(String) : []
                  const checked = arr.includes(String(ov))
                  return (
                    <label key={ov} className="inline-flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) => {
                          if (c) setVal(key, [...arr, String(ov)])
                          else setVal(key, arr.filter((x) => x !== String(ov)))
                        }}
                      />
                      <span>{String(ol)}</span>
                    </label>
                  )
                })}
              </div>
            )}

            {item.note && (
              <p
                className="text-xs text-muted-foreground [&_a]:text-primary [&_a]:underline"
                dangerouslySetInnerHTML={{ __html: item.note }}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
