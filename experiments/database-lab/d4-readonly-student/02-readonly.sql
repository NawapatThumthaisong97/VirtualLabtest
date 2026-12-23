-- D4: ลดสิทธิ์บัญชี student ให้เหลือเฉพาะ SELECT บน lab_db
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'student'@'%';
GRANT SELECT ON lab_db.* TO 'student'@'%';
FLUSH PRIVILEGES;
