-- ข้อมูลตัวอย่างเริ่มต้นสำหรับวิชา Database (MySQL)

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

CREATE TABLE IF NOT EXISTS courses (
    course_code VARCHAR(10) PRIMARY KEY,
    course_name VARCHAR(120) NOT NULL,
    credits     TINYINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS enrollments (
    student_id  VARCHAR(10) NOT NULL,
    course_code VARCHAR(10) NOT NULL,
    grade       VARCHAR(2),
    PRIMARY KEY (student_id, course_code),
    CONSTRAINT fk_enr_student FOREIGN KEY (student_id) REFERENCES students(student_id),
    CONSTRAINT fk_enr_course  FOREIGN KEY (course_code) REFERENCES courses(course_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO departments (dept_name) VALUES
    ('Computer Science'),
    ('Information Technology'),
    ('Data Science');

INSERT INTO students (student_id, full_name, dept_id, gpa, enrolled_year) VALUES
    ('670001', 'Somchai Jaidee',   1, 3.45, 2024),
    ('670002', 'Suda Rakrian',     1, 3.82, 2024),
    ('670003', 'Anan Suksamran',   2, 2.95, 2024),
    ('670004', 'Ploy Narak',       3, 3.60, 2025),
    ('670005', 'Kittipong Dee',    2, 3.10, 2025);

INSERT INTO courses (course_code, course_name, credits) VALUES
    ('CS101', 'Introduction to Programming', 3),
    ('CS202', 'Database Systems',            3),
    ('DS105', 'Statistics for Data Science', 3);

INSERT INTO enrollments (student_id, course_code, grade) VALUES
    ('670001', 'CS101', 'A'),
    ('670001', 'CS202', 'B+'),
    ('670002', 'CS101', 'A'),
    ('670002', 'CS202', 'A'),
    ('670003', 'CS202', 'B'),
    ('670004', 'DS105', 'A'),
    ('670005', 'CS101', 'B+');
