-- D1: สร้างตาราง departments และ students ปกติ แต่พิมพ์ syntax ผิดตรงตาราง courses

CREATE TABLE IF NOT EXISTS departments (
    dept_id   INT PRIMARY KEY AUTO_INCREMENT,
    dept_name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS students (
    student_id VARCHAR(10) PRIMARY KEY,
    full_name  VARCHAR(100) NOT NULL,
    dept_id    INT NOT NULL,
    gpa        DECIMAL(3, 2) NOT NULL,
    enrolled_year INT NOT NULL,
    CONSTRAINT fk_students_dept FOREIGN KEY (dept_id) REFERENCES departments(dept_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO departments (dept_name) VALUES
    ('Computer Science'),
    ('Information Technology'),
    ('Data Science');

INSERT INTO students (student_id, full_name, dept_id, gpa, enrolled_year) VALUES
    ('670001', 'Somchai Jaidee',   1, 3.45, 2024),
    ('670002', 'Suda Rakrian',     1, 3.82, 2024);

-- ตั้งใจพิมพ์ผิดตรงนี้ (CREAT TABL แทน CREATE TABLE)
CREAT TABL courses (
    course_code VARCHAR(10) PRIMARY KEY,
    course_name VARCHAR(120) NOT NULL,
    credits     TINYINT NOT NULL
);
