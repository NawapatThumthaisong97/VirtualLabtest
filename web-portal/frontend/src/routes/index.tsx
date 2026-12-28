/**
 * Routes
 * Application routes with Route Guards and Layouts
 */
import { createBrowserRouter, Navigate } from 'react-router-dom';
import RootLayout from '../components/Layout.tsx';
import ProtectedRoute from '../components/ProtectedRoute.tsx';
import { staffHomeFor } from '../utils/homePath';
import GetStartPage from '../pages/student/GetStart.tsx';
import ChooseCoursePage from '../pages/student/ChooseCourse.tsx';
import PickLabPage from '../pages/student/PickLab.tsx';
import LabPage from '../pages/student/Lab.tsx';
import GuidePage from '../pages/student/Guide.tsx';
import LoginPage from '../pages/Login.tsx';
import SSOCallbackPage from '../pages/SSOCallback.tsx';
import SchedulePage from '../pages/instructor/Schedule.tsx';
import LabListPage from '../pages/instructor/LabList.tsx';
import CourseListPage from '../pages/instructor/CourseList.tsx';
import CourseDetailPage from '../pages/instructor/CourseDetail.tsx';
import BuildingLabPage from '../pages/instructor/BuildingLab.tsx';
import BuildingDocsPage from '../pages/instructor/BuildingDocs.tsx';
import InstructorSchedulePage from '../pages/InstructorSchedule.tsx';
import AdminMonitorPage from '../pages/AdminMonitor.tsx';
import AdminDashboardPage from '../pages/AdminDashboard.tsx';
import ClassSchedulePage from '../pages/ClassSchedule.tsx';
import LogExplorerPage from '../pages/LogExplorerPage.tsx';
import SecurityPage from '../pages/SecurityPage.tsx';
import SensorstreamHomePage from '../pages/sensorstream/SensorstreamHome.tsx';
import StreamDesignerPage from '../pages/sensorstream/StreamDesigner.tsx';
import YourStackPage from '../pages/sensorstream/YourStack.tsx';
import StackDetailPage from '../pages/sensorstream/StackDetail.tsx';
import InfrastructureKeysPage from '../pages/developer/InfrastructureKeys.tsx';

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
  // DEMO: เปิดได้เฉพาะ npm run dev ยังไม่มีการ login
  ...(import.meta.env.DEV ? [{ path: '/developer/keys', element: <InfrastructureKeysPage /> }] : []),
  // Protected Application Routes
  {
    element: <ProtectedRoute />,
    children: [
      // Sensorstream: ทุก role ที่ login แล้ว (stack เป็นของแต่ละคน backend เช็กเจ้าของเอง)
      {
        element: <RootLayout />,
        children: [
          // หน้า designer ใช้ sidebar แบบ drawer (DRAWER_ONLY ใน Layout)
          { path: '/sensorstream/designer/:stackId?', element: <StreamDesignerPage /> },
          { path: '/sensorstream/stacks', element: <YourStackPage /> },
          { path: '/sensorstream/stacks/:stackId', element: <StackDetailPage /> },
          { path: '/sensorstream', element: <SensorstreamHomePage /> },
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
                // หน้าเก่าที่ลบแล้ว เผื่อมีคนบุ๊กมาร์กไว้
                path: '/instructor',
                element: <Navigate to="/instructor/courses" replace />,
              },
              {
                path: '/instructor/courses',
                element: <CourseListPage />,
              },
              {
                path: '/instructor/courses/:courseId',
                element: <CourseDetailPage />,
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
