import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RootLayout from '../components/Layout';
import * as AuthContextModule from '../contexts/AuthContext';
import type { UserRole } from '../services/auth';

function renderAt(path: string, role: UserRole) {
  vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
    user: { id: 'u1', email: 'a@b.c', name: 'A B', studentId: null, role } as never,
    isLoading: false, isAuthenticated: true, login: vi.fn(), loginWithSSO: vi.fn(),
    handleSsoCallback: vi.fn(), logout: vi.fn(), refreshUser: vi.fn(),
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RootLayout />}>
          <Route path="*" element={<p>page body</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const links = () => screen.queryAllByRole('link').map((a) => a.textContent).filter(Boolean);
const current = () => screen.getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent);

describe('App shell', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('student sees only student pages', () => {
    renderAt('/', 'student');
    expect(links()).toEqual(['Get start', 'Lab list', 'Stream Design', 'Your stack', 'Student guide']);
  });

  it('instructor sees Building Lab first, not the student lab list', () => {
    renderAt('/', 'instructor');
    expect(links()).toEqual(['Building Lab', 'Lab list', 'Schedule Lab', 'Courses management', 'Stream Design', 'Your stack', 'Building Docs']);
  });

  it.each([
    ['/courses/c1', 'student', 'Lab list'],
    ['/labs/l1', 'student', 'Lab list'],
    ['/guide', 'student', 'Student guide'],
    ['/instructor/build', 'instructor', 'Building Lab'],
    ['/instructor/build/l1', 'instructor', 'Building Lab'],
    ['/instructor/schedule', 'instructor', 'Schedule Lab'],
    ['/instructor/labs/l1', 'instructor', 'Lab list'],
    ['/instructor/docs', 'instructor', 'Building Docs'],
    ['/sensorstream', 'student', 'Stream Design'],
    ['/sensorstream/stacks', 'student', 'Your stack'],
    ['/sensorstream/stacks/s1', 'instructor', 'Your stack'],
    ['/instructor/courses', 'instructor', 'Courses management'],
    ['/instructor/courses/c1/schedule', 'instructor', 'Courses management'],
  ] as const)('%s highlights exactly one item', (path, role, label) => {
    renderAt(path, role);
    expect(current()).toEqual([label]);
  });

  it('menu button hides the sidebar and the choice survives a remount', () => {
    const first = renderAt('/', 'student');
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(screen.queryByRole('navigation')).toBeNull();
    first.unmount();
    renderAt('/courses', 'student');
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByText('page body')).toBeDefined();
  });

  it('a section can be collapsed', () => {
    renderAt('/', 'student');
    const toggle = screen.getByRole('button', { name: 'Lab Service' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('link', { name: 'Lab list' })).toBeNull();
  });

  it('Stream designer keeps the sidebar as a drawer even on a wide screen', () => {
    renderAt('/sensorstream/designer/s1', 'student');
    expect(screen.queryByRole('navigation')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(current()).toEqual(['Stream Design']);
  });

  it('narrow screens start closed; picking a page or Escape closes the drawer', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    renderAt('/', 'student');
    const menu = screen.getByRole('button', { name: 'Menu' });
    expect(screen.queryByRole('navigation')).toBeNull();
    fireEvent.click(menu);
    fireEvent.click(screen.getByRole('link', { name: 'Lab list' }));
    expect(screen.queryByRole('navigation')).toBeNull();
    fireEvent.click(menu);
    expect(screen.getByRole('navigation')).toBeDefined();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
