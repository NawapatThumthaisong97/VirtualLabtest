import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import LecturerApp from './pages/LecturerApp.jsx';
import StudentPage from './pages/StudentPage.jsx';
import './styles/global.css';

// Two entry points, picked by the URL hash:
//   #/            -> lecturer (full app: Building Lab, Lab list, Schedule Lab, Building Docs)
//   #/student     -> student (Get start, Lab list, Student guide)
function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash.startsWith('#/student') ? <StudentPage /> : <LecturerApp />;
}

createRoot(document.getElementById('root')).render(<Root />);
