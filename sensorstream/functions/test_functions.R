# รัน: ./faasr-local/run.sh test
setwd(Sys.getenv("FUNCTIONS_DIR", "."))
source("fetch_data.R"); source("summarize.R"); source("report.R")

rows <- function(sec, bear, moved = 0) {
  data.frame(ts = format(as.POSIXct("2026-12-18 06:00:00", tz = "Asia/Bangkok") + sec, "%Y-%m-%dT%H:%M:%S+07:00"),
             bear = as.character(bear), moved = as.character(moved))
}
every5 <- function(bear) rows(5 * (seq_along(bear) - 1), bear)

# หาย 1 นาที: เห็น 6 ครั้ง ไม่เห็น 12 ครั้ง เห็น 6 ครั้ง
s <- summarize_rows(every5(rep(c(1, 0, 1), c(6, 12, 6))))
stopifnot(length(s$missing) == 1, s$missing[[1]]$seconds == 60, !s$missing[[1]]$ongoing,
          s$missing[[1]]$start == "2026-12-18T06:00:30+07:00", s$missing[[1]]$end == "2026-12-18T06:01:30+07:00",
          s$present_pct == 50, s$observed_seconds == 120, length(s$no_data) == 0)

# พลาด 2 เฟรมไม่นับว่าหาย พลาด 3 เฟรมนับ
stopifnot(length(summarize_rows(every5(c(1, 0, 0, 1)))$missing) == 0,
          summarize_rows(every5(c(1, 0, 0, 1)))$present_pct == 100,
          length(summarize_rows(every5(c(1, 0, 0, 0, 1)))$missing) == 1)

# กล้องปิด 10 นาที เป็นไม่มีข้อมูล ไม่ใช่หาย และไม่เอามาคิด %
s <- summarize_rows(rows(c(0, 5, 605, 610), 1))
stopifnot(length(s$missing) == 0, length(s$no_data) == 1, s$no_data[[1]]$seconds == 595, s$present_pct == 100)

# ไม่เห็น 2 ครั้ง กล้องปิด แล้วไม่เห็นอีก 2 ครั้ง ไม่ต่อกันเป็นช่วงเดียว
stopifnot(length(summarize_rows(rows(c(0, 5, 605, 610), 0))$missing) == 0)

# ยังหายอยู่ตอนสรุป, ไม่มีแถวเลย, มีแถวเดียว
stopifnot(summarize_rows(every5(c(1, 0, 0, 0)))$missing[[1]]$ongoing)
empty <- summarize_rows(rows(numeric(), character(), character()))
stopifnot(is.null(empty$present_pct), empty$moves == 0, summarize_rows(every5(1))$present_pct == 100)
stopifnot(grepl("ยังไม่มีข้อมูล", report_html(c(list(date = "d", device = "x"), empty))))
stopifnot(summarize_rows(rows(c(0, 5, 10), 1, c(0, 1, 1)))$moves == 2)

# fetch_data ตัดแถวขาด แถวซ้ำ และอุปกรณ์อื่น
faasr_put_file <- function(...) NULL
faasr_log <- function(m) cat(m, "\n")
here <- tempfile(); dir.create(here); setwd(here)
writeLines(c("ts,device,bear,conf,x,y,moved",
             "2026-12-18T06:00:05+07:00,home-cam,1,0.8,1,2,0",
             "2026-12-18T06:00:00+07:00,home-cam,0,0.0,,,0",
             "2026-12-18T06:0", "2026-12-18T06:00:05+07:00,home-cam,1,0.8,1,2,0",
             "2026-12-18T06:00:10+07:00,other,1,0.8,1,2,0"), "2026-12-18.csv")
fetch_data("home-cam", here, "2026-12-18")
stopifnot(identical(substr(read.csv("clean.csv")$ts, 12, 19), c("06:00:00", "06:00:05")))
fetch_data("home-cam", here, "2026-01-01")
stopifnot(nrow(read.csv("clean.csv")) == 0)

# raw_dir ว่าง = ดึงจาก S3 ถ้าไม่มีไฟล์ก็ได้ clean.csv ว่าง ไม่ล้ม
faasr_get_file <- function(remote_folder, remote_file, local_file, ...) {
  stopifnot(remote_folder == "raw")
  if (remote_file != "2026-12-18.csv") stop("NoSuchKey")
  file.copy(file.path(here, remote_file), local_file, overwrite = TRUE)
}
fetch_data("home-cam", "", "2026-12-18")
stopifnot(nrow(read.csv("clean.csv")) == 2)
fetch_data("home-cam", "", "2026-01-02")
stopifnot(nrow(read.csv("clean.csv")) == 0)
# prefix: ว่าง = path เดิม, มีค่า = ทุกไฟล์อยู่ใต้ stacks/<slug>/ ไม่ทับ stack อื่น
stopifnot(stack_path("") == "", stack_path("", "raw") == "raw",
          stack_path("stacks/cap", "raw") == "stacks/cap/raw", stack_path("stacks/cap/", "") == "stacks/cap")
puts <- character(); gets <- character()
faasr_put_file <- function(local_file, remote_file, remote_folder = ".", ...) {
  puts <<- c(puts, file.path(remote_folder, remote_file))
}
faasr_get_file <- function(local_file, remote_file, remote_folder = ".", ...) {
  gets <<- c(gets, file.path(remote_folder, remote_file))
  src <- switch(remote_file, "2026-12-18.csv" = file.path(here, remote_file), "clean.csv" = "clean.csv",
                "date.txt" = "date.txt", "summary.json" = "summary.json", stop("NoSuchKey"))
  if (normalizePath(src, mustWork = FALSE) != normalizePath(local_file, mustWork = FALSE)) file.copy(src, local_file, overwrite = TRUE)
}
fetch_data("home-cam", "", "2026-12-18", prefix = "stacks/cap"); summarize("home-cam", prefix = "stacks/cap"); report(prefix = "stacks/cap")
stopifnot(identical(gets, c("stacks/cap/raw/2026-12-18.csv", "stacks/cap/clean/clean.csv", "stacks/cap/clean/date.txt", "stacks/cap/summary.json")))
stopifnot(identical(puts, c("stacks/cap/clean/clean.csv", "stacks/cap/clean/date.txt", "stacks/cap/summary.json",
                            "stacks/cap/history/2026-12-18.json", "stacks/cap/report.html")))
puts <- character(); gets <- character()
fetch_data("home-cam", "", "2026-12-18"); summarize("home-cam"); report()
# file.path("", x) ใน R ได้ "/x" ส่วน FaaSr ตัด / หน้าออกเอง จึงเทียบหลังตัด
stopifnot(identical(sub("^/", "", puts), c("clean/clean.csv", "clean/date.txt", "summary.json", "history/2026-12-18.json", "report.html")))
cat("ผ่านทั้งหมด\n")
