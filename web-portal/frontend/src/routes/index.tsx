/**
 * Routes
 * Application routes with Route Guards and Layouts
 */
import { createBrowserRouter } from 'react-router-dom';
import RootLayout from '../components/Layout.tsx';
import ProtectedRoute from '../components/ProtectedRoute.tsx';
import { staffHomeFor } from '../utils/homePath';
import ImagesPage from '../pages/Images.tsx';
import CoursesPage from '../pages/Courses.tsx';
import GetStartPage from '../pages/student/GetStart.tsx';
import ChooseCoursePage from '../pages/student/ChooseCourse.tsx';
import PickLabPage from '../pages/student/PickLab.tsx';
import LabPage from '../pages/student/Lab.tsx';
import GuidePage from '../pages/student/Guide.tsx';
import LoginPage from '../pages/Login.tsx';
import SSOCallbackPage from '../pages/SSOCallback.tsx';
import SchedulePage from '../pages/instructor/Schedule.tsx';
import LabListPage from '../pages/instructor/LabList.tsx';
import BuildingLabPage from '../pages/instructor/BuildingLab.tsx';
import BuildingDocsPage from '../pages/instructor/BuildingDocs.tsx';
import InstructorPage from '../pages/Instructor.tsx';
import InstructorCoursePage from '../pages/InstructorCourse.tsx';
import InstructorSchedulePage from '../pages/InstructorSchedule.tsx';
import AdminMonitorPage from '../pages/AdminMonitor.tsx';
import AdminDashboardPage from '../pages/AdminDashboard.tsx';
import ClassSchedulePage from '../pages/ClassSchedule.tsx';
import LogExplorerPage from '../pages/LogExplorerPage.tsx';
import SecurityPage from '../pages/SecurityPage.tsx';

export const router = createBrowserRouter([
  // Public auth pages: no navbar, no footer
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/auth/callback',
    element: <SSOCallbackPage />,
  },
  // Protected Application Routes
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RootLayout />,
        children: [
          {
            path: '/images',
            element: <ImagesPage />,
          },
        ],
      },
      // หน้าแรก: นักศึกษาได้ Get start, อาจารย์ / admin ไป Building Lab (docs/UI_REDESIGN.md D7)
      {
        element: <ProtectedRoute allowedRoles={['student']} redirectTo="/instructor/build" />,
        children: [
          {
            element: <RootLayout />,
            children: [
              {
                path: '/',
                element: <GetStartPage />,
              },
            ],
          },
        ],
      },
      // หน้าของนักศึกษา — อาจารย์ / admin เด้งไปหน้าของตัวเอง (staffHomeFor)
      {
        element: <ProtectedRoute allowedRoles={['student']} redirectTo={staffHomeFor} />,
        children: [
          {
            element: <RootLayout />,
            children: [
              {
                path: '/courses',
                element: <ChooseCoursePage />,
              },
              {
                path: '/courses/:courseId',
                element: <PickLabPage />,
              },
              {
                path: '/labs/:labId',
                element: <LabPage />,
              },
              {
                path: '/guide',
                element: <GuidePage />,
              },
            ],
          },
        ],
      },
      // Instructor pages: navbar + sidebar, restricted to instructor & admin
      {
        element: <ProtectedRoute allowedRoles={['instructor', 'admin']} />,
        children: [
          {
            element: <RootLayout />,
            children: [
              {
                // route เดียว: ได้ labId ตอนเริ่มอัปแล้วหน้าไม่ถูกสร้างใหม่ animation จึงไม่ขาด
                path: '/instructor/build/:labId?',
                element: <BuildingLabPage />,
              },
              {
                // route เดียว รายการกับรายละเอียดจึงเลื่อนสลับกันได้
                path: '/instructor/labs/:labId?',
                element: <LabListPage />,
              },
              {
                path: '/instructor/schedule',
                element: <SchedulePage />,
              },
              {
                path: '/instructor/docs',
                element: <BuildingDocsPage />,
              },
              {
                path: '/instructor',
                element: <InstructorPage />,
              },
              {
                // Instructor Console: การ์ดวิชาที่สอน 
                path: '/instructor/courses',
                element: (
                  <CoursesPage
                    title="Instructor Console"
                    linkTo={(course) => `/instructor/courses/${course.id}`}
                    canCreate
                  />
                ),
              },
              {
                path: '/instructor/courses/:courseId',
                element: <InstructorCoursePage />,
              },
              {
                // ปฏิทินห้องแลป + ส่งคำขอจองคาบ (docs/INSTRUCTOR_SCHEDULE.md)
                path: '/instructor/courses/:courseId/schedule',
                element: <InstructorSchedulePage />,
              },
            ],
          },
        ],
      },
      // Admin Monitor & SIEM Dashboard: restricted strictly to 'admin'
      {
        element: <ProtectedRoute allowedRoles={['admin']} />,
        children: [
          // Admin dashboard: layout ของตัวเอง (Design system) ไม่ใช้ navbar / footer ของหน้านักศึกษา
          {
            path: '/admin',
            element: <AdminDashboardPage />,
          },
          {
            path: '/admin/scheduler',
            element: <ClassSchedulePage />,
          },
          {
            path: '/admin/logs',
            element: <LogExplorerPage />,
          },
          {
            // Grafana SIEM ของ Nawapat ฝังเต็มจอ (โทนมืด)
            path: '/admin/security',
            element: <SecurityPage />,
          },
          {
            element: <RootLayout />,
            children: [
              {
                path: '/admin/monitor',
                element: <AdminMonitorPage />,
              },
              {
                path: '/monitor',
                element: <AdminMonitorPage />,
              },
            ],
          },
        ],
      },
    ],
  },
]);

export default router;
