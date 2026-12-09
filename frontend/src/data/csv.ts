// CSV 序列化与浏览器下载：工作台导出与交班清单共用同一套列规则。

export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  // 防止以 = + @ - 开头的单元格被表格软件当成公式。
  if (/^[=+@-]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

/**
 * 按 columns 给定的列顺序把行对象序列化成 CSV（带 UTF-8 BOM，Excel 直接打开不乱码）。
 * 列顺序与工作台 CSV 完全一致：id、模块登记字段、status。
 */
export function buildCsv(columns: string[], rows: Record<string, unknown>[]): string {
  const lines = [columns.map(csvCell).join(',')]
  for (const row of rows) {
    lines.push(columns.map((column) => csvCell(row[column] ?? '')).join(','))
  }
  return `﻿${lines.join('\n')}`
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  // 给浏览器一点时间把下载接管走，再释放对象 URL。
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}
