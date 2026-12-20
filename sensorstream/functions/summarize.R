# สรุปว่าตุ๊กตาอยู่กี่ % ขยับกี่ครั้ง และหายช่วงไหน
summarize <- function(device, interval_seconds = 5, prefix = "") {
  faasr_get_file(remote_folder = stack_path(prefix, "clean"), remote_file = "clean.csv", local_file = "clean.csv")
  faasr_get_file(remote_folder = stack_path(prefix, "clean"), remote_file = "date.txt", local_file = "date.txt")
  rows <- read.csv("clean.csv", colClasses = "character")
  date <- readLines("date.txt")

  result <- c(list(date = date, device = device), summarize_rows(rows, interval_seconds))
  jsonlite::write_json(result, "summary.json", auto_unbox = TRUE, pretty = TRUE, null = "null", digits = NA)
  faasr_put_file(local_file = "summary.json", remote_folder = stack_path(prefix), remote_file = "summary.json")
  faasr_put_file(local_file = "summary.json", remote_folder = stack_path(prefix, "history"), remote_file = paste0(date, ".json"))
  faasr_log(sprintf("summarize %s: หาย %d ช่วง", date, length(result$missing)))
}

# max_gap: ไม่มีข้อความเกินกี่วินาทีจึงนับว่า "ไม่มีข้อมูล" (กล้องปิด) ซึ่งไม่ใช่ "หาย"
# min_misses: ต้องไม่เห็นติดกันกี่ครั้งจึงนับว่าหาย กัน YOLO พลาดเฟรมเดียว
summarize_rows <- function(rows, interval = 5, max_gap = 30, min_misses = 3) {
  n <- nrow(rows)
  if (n == 0) {
    return(list(first_ts = NULL, last_ts = NULL, observed_seconds = 0, present_pct = NULL,
                moves = 0, missing = list(), no_data = list()))
  }
  t <- as.numeric(as.POSIXct(rows$ts, format = "%Y-%m-%dT%H:%M:%S", tz = "Asia/Bangkok"))
  stamp <- function(s) {
    format(as.POSIXct(s, origin = "1970-01-01"), "%Y-%m-%dT%H:%M:%S+07:00", tz = "Asia/Bangkok")
  }
  range_of <- function(from, to, ...) {
    list(start = stamp(from), end = stamp(to), seconds = round(to - from), ...)
  }

  # แต่ละแถวมีผลไปจนถึงแถวถัดไป ยกเว้นก่อนช่วงไม่มีข้อมูลกับแถวสุดท้าย ให้นับแค่หนึ่งรอบ
  gap <- c(diff(t), Inf)
  until <- ifelse(gap > max_gap, t + interval, t + gap)

  bear <- rows$bear == "1"
  block <- cumsum(c(TRUE, bear[-1] != bear[-n] | gap[-n] > max_gap))
  present <- rep(TRUE, n)
  missing <- list()
  for (i in split(seq_len(n), block)) {
    if (bear[i[1]] || length(i) < min_misses) next
    present[i] <- FALSE
    last <- i[length(i)]
    missing[[length(missing) + 1]] <- range_of(t[i[1]], until[last], ongoing = last == n)
  }
  no_data <- lapply(which(gap[-n] > max_gap), function(i) range_of(until[i], t[i + 1]))

  seconds <- until - t
  list(
    first_ts = stamp(t[1]), last_ts = stamp(t[n]),
    observed_seconds = round(sum(seconds)),
    present_pct = round(100 * sum(seconds[present]) / sum(seconds), 1),
    moves = sum(rows$moved == "1"), missing = missing, no_data = no_data
  )
}

# โฟลเดอร์ใน S3 ของ stack นี้: prefix ว่าง = ที่เดิม (stack เดียว), มีค่า = stacks/<slug>/<folder>
stack_path <- function(prefix, folder = "") {
  gsub("^/+|/+$", "", gsub("/+", "/", paste(prefix, folder, sep = "/")))
}
