import * as React from "react"
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Inbox,
  RefreshCw,
} from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { NativeSelect } from "@/components/ui/select"
import { cn } from "@/lib/utils"

export interface ColumnDef<T> {
  key: string
  header: React.ReactNode
  cell: (row: T, index: number) => React.ReactNode
  className?: string
  headerClassName?: string
}

interface DataTableProps<T> {
  columns: ColumnDef<T>[]
  data: T[]
  total?: number
  loading?: boolean
  rowKey: (row: T, index: number) => string | number
  selectable?: boolean
  selectedKeys?: Set<string | number>
  onSelectionChange?: (keys: Set<string | number>, rows: T[]) => void
  page?: number
  pageSize?: number
  onPageChange?: (page: number) => void
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  toolbar?: React.ReactNode
  onRefresh?: () => void
  emptyText?: string
  emptyDescription?: string
  hidePagination?: boolean
}

export function DataTable<T>({
  columns,
  data,
  total,
  loading = false,
  rowKey,
  selectable = false,
  selectedKeys,
  onSelectionChange,
  page = 1,
  pageSize = 20,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [15, 20, 30, 50, 100],
  toolbar,
  onRefresh,
  emptyText = "暂无数据",
  emptyDescription = "当前条件下没有找到匹配的记录",
  hidePagination = false,
}: DataTableProps<T>) {
  const effectiveTotal = total ?? data.length
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / pageSize))

  const allKeys = React.useMemo(() => data.map((r, i) => rowKey(r, i)), [data, rowKey])
  const allSelected =
    selectable && allKeys.length > 0 && selectedKeys != null && allKeys.every((k) => selectedKeys.has(k))
  const someSelected =
    selectable && !allSelected && selectedKeys != null && allKeys.some((k) => selectedKeys.has(k))

  const toggleAll = (checked: boolean) => {
    if (!onSelectionChange) return
    if (checked) {
      const next = new Set<string | number>(allKeys)
      onSelectionChange(next, data)
    } else {
      onSelectionChange(new Set(), [])
    }
  }

  const toggleRow = (key: string | number, checked: boolean) => {
    if (!onSelectionChange) return
    const next = new Set(selectedKeys ?? [])
    if (checked) next.add(key)
    else next.delete(key)
    const rows = data.filter((r, i) => next.has(rowKey(r, i)))
    onSelectionChange(next, rows)
  }

  return (
    <div className="space-y-3">
      {(toolbar || onRefresh) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 flex-wrap flex-1">{toolbar}</div>
          {onRefresh && (
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading} className="shrink-0 self-start sm:self-auto">
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
              刷新
            </Button>
          )}
        </div>
      )}

      <div className="rounded-xl border bg-card shadow-xs overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              {selectable && (
                <TableHead className="w-10 text-center">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={(v) => toggleAll(Boolean(v))}
                    aria-label="全选"
                  />
                </TableHead>
              )}
              {columns.map((col) => (
                <TableHead key={col.key} className={col.headerClassName}>
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: Math.min(pageSize, 6) }).map((_, i) => (
                <TableRow key={`sk-${i}`}>
                  {selectable && (
                    <TableCell className="w-10">
                      <Skeleton className="size-4 mx-auto" />
                    </TableCell>
                  )}
                  {columns.map((col) => (
                    <TableCell key={col.key}>
                      <Skeleton className="h-4 w-full max-w-[180px]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : data.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length + (selectable ? 1 : 0)} className="h-40 text-center">
                  <div className="flex flex-col items-center justify-center gap-1.5 text-muted-foreground">
                    <Inbox className="size-8 opacity-40" />
                    <div className="text-sm font-medium text-foreground/80">{emptyText}</div>
                    <div className="text-xs">{emptyDescription}</div>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              data.map((row, index) => {
                const key = rowKey(row, index)
                const isSelected = selectedKeys?.has(key) ?? false
                return (
                  <TableRow key={String(key)} data-state={isSelected ? "selected" : undefined}>
                    {selectable && (
                      <TableCell className="w-10 text-center">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(v) => toggleRow(key, Boolean(v))}
                          aria-label="选择行"
                        />
                      </TableCell>
                    )}
                    {columns.map((col) => (
                      <TableCell key={col.key} className={col.className}>
                        {col.cell(row, index)}
                      </TableCell>
                    ))}
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {!hidePagination && (onPageChange || effectiveTotal > 0) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground px-1">
          <div className="flex items-center gap-2">
            <span>
              共 <strong className="text-foreground tabular-nums">{effectiveTotal}</strong> 条
              {selectable && selectedKeys && selectedKeys.size > 0 && (
                <span className="ml-2 text-primary font-medium">已选 {selectedKeys.size} 条</span>
              )}
            </span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {onPageSizeChange && (
              <div className="flex items-center gap-1.5">
                <span>每页</span>
                <div className="w-20">
                  <NativeSelect
                    value={String(pageSize)}
                    onChange={(e) => onPageSizeChange(Number(e.target.value))}
                    className="h-8 text-xs"
                  >
                    {pageSizeOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt} 条
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
            )}
            {onPageChange && (
              <div className="flex items-center gap-1">
                <span className="mr-1 tabular-nums">
                  第 {page} / {totalPages} 页
                </span>
                <Button variant="outline" size="icon-xs" disabled={page <= 1 || loading} onClick={() => onPageChange(1)}>
                  <ChevronsLeft className="size-3.5" />
                </Button>
                <Button variant="outline" size="icon-xs" disabled={page <= 1 || loading} onClick={() => onPageChange(page - 1)}>
                  <ChevronLeft className="size-3.5" />
                </Button>
                <Button variant="outline" size="icon-xs" disabled={page >= totalPages || loading} onClick={() => onPageChange(page + 1)}>
                  <ChevronRight className="size-3.5" />
                </Button>
                <Button variant="outline" size="icon-xs" disabled={page >= totalPages || loading} onClick={() => onPageChange(totalPages)}>
                  <ChevronsRight className="size-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
