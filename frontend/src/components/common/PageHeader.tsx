import * as React from "react"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface PageHeaderProps {
  title: React.ReactNode
  description?: React.ReactNode
  backHref?: string
  onBack?: () => void
  actions?: React.ReactNode
  badge?: React.ReactNode
  className?: string
  navigate?: (url: string) => void
}

export function PageHeader({
  title,
  description,
  backHref,
  onBack,
  actions,
  badge,
  className,
  navigate,
}: PageHeaderProps) {
  const handleBack = () => {
    if (onBack) return onBack()
    if (backHref && navigate) return navigate(backHref)
    if (backHref) window.location.href = backHref
  }

  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-1", className)}>
      <div className="flex items-start gap-3 min-w-0">
        {(backHref || onBack) && (
          <Button variant="outline" size="icon-sm" onClick={handleBack} className="mt-0.5 shrink-0" title="返回">
            <ArrowLeft className="size-4" />
          </Button>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-semibold tracking-tight truncate">{title}</h1>
            {badge}
          </div>
          {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  )
}
