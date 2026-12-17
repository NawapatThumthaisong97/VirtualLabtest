/** ประเภทวิชา + แผน lab ตั้งต้นที่อาจารย์คัดลอกไปใช้เตรียม image */
import database from '../../assets/student/course-database.jpg';
import programming from '../../assets/student/course-programming.jpg';
import software from '../../assets/student/course-software-engineering.jpg';

export interface LabPlan {
  name: string;
  detail: string;
  image: string;
  plan: string;
}

export const LAB_PLANS: LabPlan[] = [
  {
    name: 'Software Engineer',
    detail: 'Web, backend and team projects',
    image: software,
    plan: `Lab Plan: Software Engineering Fundamentals

1. Base OS: Ubuntu 22.04 LTS
2. Language & runtime: Node.js 20 LTS and Java 17 (OpenJDK)
3. Required tools: git, Docker CLI, Maven, VS Code Server
4. Resources per student: 2 vCPU, 4 GB RAM, 50 GB disk
5. Access & network: VS Code Server on port 8080, outbound internet allowed for package registries only`,
  },
  {
    name: 'Database',
    detail: 'SQL, schema design and queries',
    image: database,
    plan: `Lab Plan: Database Systems

1. Base OS: Ubuntu 22.04 LTS
2. Database engines: PostgreSQL 16 and MySQL 8.0
3. Required tools: psql, mysql client, pgAdmin 4
4. Resources per student: 2 vCPU, 4 GB RAM, 50 GB disk
5. Access & network: pgAdmin on port 5050, database ports reachable only from the student’s own lab`,
  },
  {
    name: 'Programming',
    detail: 'Python, data and scripting',
    image: programming,
    plan: `Lab Plan: Intro to Data Science with Python

1. Base OS: Ubuntu 22.04 LTS
2. Language & runtime: Python 3.11 with pip and venv
3. Required packages: numpy, pandas, matplotlib, scikit-learn, jupyterlab
4. Resources per student: 2 vCPU, 4 GB RAM, 50 GB disk
5. Access & network: JupyterLab on port 8888, outbound internet allowed for pip only`,
  },
];
