# ทำหน้า HTML จาก summary.json
report <- function(prefix = "") {
  faasr_get_file(remote_folder = stack_path(prefix), remote_file = "summary.json", local_file = "summary.json")
  writeLines(report_html(jsonlite::read_json("summary.json")), "report.html", useBytes = TRUE)
  faasr_put_file(local_file = "report.html", remote_folder = stack_path(prefix), remote_file = "report.html")
  faasr_log("report: เขียน report.html แล้ว")
}

report_html <- function(s) {
  clock <- function(ts) substr(ts, 12, 19)
  duration <- function(sec) {
    if (sec >= 3600) sprintf("%d ชม. %d นาที", sec %/% 3600, (sec %% 3600) %/% 60)
    else if (sec >= 60) sprintf("%d นาที %d วินาที", sec %/% 60, sec %% 60)
    else sprintf("%d วินาที", sec)
  }
  ranges <- function(items, none) {
    if (length(items) == 0) return(sprintf("<p>%s</p>", none))
    li <- vapply(items, function(r) {
      end <- if (isTRUE(r$ongoing)) "ตอนนี้" else clock(r$end)
      sprintf("<li>%s – %s (%s)</li>", clock(r$start), end, duration(as.integer(r$seconds)))
    }, "")
    paste0("<ul>", paste(li, collapse = ""), "</ul>")
  }
  pct <- if (is.null(s$present_pct)) "ยังไม่มีข้อมูล" else sprintf("%.1f%%", s$present_pct)
  seen <- if (is.null(s$last_ts)) "–" else clock(s$last_ts)
  paste0(
    '<!DOCTYPE html>\n<html lang="th"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>สถานะตุ๊กตาวันนี้</title>',
    "<style>body{font:16px/1.6 'Noto Sans Thai','Noto Sans',sans-serif;max-width:640px;margin:40px auto;",
    "padding:0 16px;color:#111}b{display:block;font-size:40px;line-height:1.2}</style></head><body>",
    "<h1>สถานะตุ๊กตาวันนี้</h1><p>", s$date, " · ", s$device, " · ข้อมูลล่าสุด ", seen, "</p>",
    "<p>อยู่หน้ากล้อง<b>", pct, "</b></p><p>ขยับ<b>", s$moves, " ครั้ง</b></p>",
    "<h2>ช่วงที่หาย</h2>", ranges(s$missing, "ไม่หายเลย"),
    "<h2>ช่วงที่ไม่มีข้อมูล</h2>", ranges(s$no_data, "ไม่มี"), "</body></html>"
  )
}

# โฟลเดอร์ใน S3 ของ stack นี้: prefix ว่าง = ที่เดิม (stack เดียว), มีค่า = stacks/<slug>/<folder>
stack_path <- function(prefix, folder = "") {
  gsub("^/+|/+$", "", gsub("/+", "/", paste(prefix, folder, sep = "/")))
}
