import * as React from "react"
import { Inbox } from "lucide-react"

interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-12 px-6 text-center bg-muted/20">
      <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground mb-3">
        {icon || <Inbox className="size-5" />}
      </div>
      <div className="text-sm font-medium">{title}</div>
      {description && <p className="text-xs text-muted-foreground mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
