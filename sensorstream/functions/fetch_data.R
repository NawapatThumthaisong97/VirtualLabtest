# อ่าน CSV ดิบของวัน ตัดแถวเสียและแถวซ้ำ แล้วส่ง clean.csv ให้ขั้นต่อไป
fetch_data <- function(device, raw_dir, date = "") {
  if (!nzchar(date)) {
    # ถอยไป 5 นาที รอบแรกหลังเที่ยงคืนจะได้เก็บช่วงท้ายของเมื่อวานให้ครบ
    date <- format(Sys.time() - 300, "%Y-%m-%d", tz = "Asia/Bangkok")
  }
  columns <- c("ts", "device", "bear", "conf", "x", "y", "moved")
  path <- file.path(raw_dir, paste0(date, ".csv"))
  rows <- if (file.exists(path)) {
    read.csv(path, colClasses = "character", fill = TRUE)
  } else {
    as.data.frame(setNames(rep(list(character()), length(columns)), columns))
  }

  ok <- grepl("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\+07:00$", rows$ts) &
    rows$bear %in% c("0", "1") & rows$moved %in% c("0", "1")
  clean <- rows[ok & rows$device == device, columns]
  clean <- clean[order(clean$ts), ]
  clean <- clean[!duplicated(clean$ts), ]

  write.csv(clean, "clean.csv", row.names = FALSE, quote = FALSE, na = "")
  writeLines(date, "date.txt")
  faasr_put_file(local_file = "clean.csv", remote_folder = "clean", remote_file = "clean.csv")
  faasr_put_file(local_file = "date.txt", remote_folder = "clean", remote_file = "date.txt")
  faasr_log(sprintf("fetch_data %s: ใช้ %d แถว ทิ้ง %d แถวเสีย", date, nrow(clean), sum(!ok)))
}
