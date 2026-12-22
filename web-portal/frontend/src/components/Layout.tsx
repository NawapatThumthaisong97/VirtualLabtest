/**
 * Root Layout Component
 * แถบหัวดำ + sidebar ตาม role (docs/UI_REDESIGN.md PR 2) ใช้กับหน้านักศึกษาและอาจารย์ทุกหน้า
 * หน้า admin มี layout ของตัวเอง
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Navigation from './Navigation.tsx';
import Sidebar from './shell/Sidebar';
import { navFor } from './shell/navItems';
import { useIsDesktop } from './shell/useIsDesktop';
import { usePersistedFlag } from './shell/usePersistedFlag';

const SIDEBAR_ID = 'app-sidebar';

// ฟอนต์ของ re-design ตั้งที่ตัวแปร utility font-sans ข้างในจึงเปลี่ยนตาม โดยหน้า login / admin ยังเป็น Inter
const SHELL_FONT = {
  '--font-sans': "'Noto Sans', 'Inter', ui-sans-serif, system-ui, sans-serif",
  fontFamily: 'var(--font-sans)',
} as CSSProperties;

// Metadata configuration (similar to Next.js)
const APP_METADATA = {
  title: 'Virtual Lab',
  description: 'Virtual Lab Application',
  themeColor: '#ffffff',
  colorScheme: 'light',
} as const;

// Set metadata on mount
function setMetadata() {
  document.title = APP_METADATA.title;
  
  // Set description meta tag
  let metaDescription = document.querySelector('meta[name="description"]');
  if (!metaDescription) {
    metaDescription = document.createElement('meta');
    metaDescription.setAttribute('name', 'description');
    document.head.appendChild(metaDescription);
  }
  metaDescription.setAttribute('content', APP_METADATA.description);
  
  // Set theme color
  let metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (!metaThemeColor) {
    metaThemeColor = document.createElement('meta');
    metaThemeColor.setAttribute('name', 'theme-color');
    document.head.appendChild(metaThemeColor);
  }
  metaThemeColor.setAttribute('content', APP_METADATA.themeColor);
  
  // Set color scheme
  let metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  if (!metaColorScheme) {
    metaColorScheme = document.createElement('meta');
    metaColorScheme.setAttribute('name', 'color-scheme');
    document.head.appendChild(metaColorScheme);
  }
  metaColorScheme.setAttribute('content', APP_METADATA.colorScheme);
}

/** ส่งให้หน้าลูกผ่าน useOutletContext */
export type ShellContext = { setNavFaded: (faded: boolean) => void };

const DRAWER_ONLY = /^\/sensorstream\/designer(\/|$)/;

export default function RootLayout() {
  const { user } = useAuth();
  // Stream designer ต้องใช้พื้นที่เต็มจอ: sidebar เป็น drawer แบบมือถือแม้จอกว้าง
  const drawerOnly = DRAWER_ONLY.test(useLocation().pathname);
  const isDesktop = useIsDesktop() && !drawerOnly;
  const [pinned, setPinned] = usePersistedFlag('vlab.sidebar', true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // หน้าลูกสั่งให้ sidebar จางได้ (หน้า Sensorstream ตอนกด Let's start ตาม prototype)
  const [navFaded, setNavFaded] = useState(false);
  const shell = useMemo<ShellContext>(() => ({ setNavFaded }), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  useEffect(() => {
    setMetadata();
  }, []);

  const sections = navFor(user?.role);
  const open = sections.length > 0 && (isDesktop ? pinned : drawerOpen);
  const toggle = () => (isDesktop ? setPinned(!pinned) : setDrawerOpen(!drawerOpen));

  return (
    <div className="flex min-h-screen flex-col" style={SHELL_FONT}>
      <Navigation menuOpen={open} menuId={SIDEBAR_ID} onToggleMenu={toggle} />
      <div className="flex flex-1">
        {open && (
          <div className="flex flex-none" style={{ opacity: navFaded ? 0 : 1, transition: 'opacity 400ms ease' }}>
            <Sidebar id={SIDEBAR_ID} sections={sections} drawer={!isDesktop} onClose={closeDrawer} />
          </div>
        )}
        <main className="min-w-0 flex-1">
          <Outlet context={shell} />
        </main>
      </div>
    </div>
  );
}
