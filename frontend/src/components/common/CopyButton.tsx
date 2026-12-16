import * as React from "react"
import { Check, Copy } from "lucide-react"
import { Button, type ButtonProps } from "@/components/ui/button"
import { copyToClipboard } from "@/lib/utils"

interface CopyButtonProps extends Omit<ButtonProps, "onClick"> {
  text: string
  label?: string
  toastLabel?: string
}

export function CopyButton({ text, label, toastLabel = "已复制到剪贴板", size = "icon-xs", variant = "ghost", ...props }: CopyButtonProps) {
  const [copied, setCopied] = React.useState(false)

  const handleCopy = async () => {
    const ok = await copyToClipboard(text, toastLabel)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }
  }

  return (
    <Button variant={variant} size={size} onClick={handleCopy} title={label || "复制"} {...props}>
      {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
      {label && <span>{copied ? "已复制" : label}</span>}
    </Button>
  )
}
