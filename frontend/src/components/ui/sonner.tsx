import { Toaster as Sonner, type ToasterProps } from "sonner"

export function Toaster({ theme = "system", ...props }: ToasterProps) {
  return (
    <Sonner
      theme={theme}
      position="top-right"
      richColors
      closeButton
      className="toaster group"
      toastOptions={{
        classNames: {
          toast: "group toast border-border bg-background text-foreground shadow-lg rounded-lg",
          description: "text-muted-foreground",
        },
      }}
      {...props}
    />
  )
}
