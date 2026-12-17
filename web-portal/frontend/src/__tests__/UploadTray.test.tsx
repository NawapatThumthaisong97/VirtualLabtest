import { describe, expect, it } from 'vitest';
import { render, renderHook } from '@testing-library/react';
import UploadTray, { useWarnBeforeUnload } from '../components/UploadTray';

describe('UploadTray', () => {
  it('renders nothing when there is no upload', () => {
    const { container } = render(<UploadTray />);
    expect(container.innerHTML).toBe('');
  });

  it('warns before the tab is closed only while an upload is running', () => {
    const { rerender, unmount } = renderHook(({ active }) => useWarnBeforeUnload(active), {
      initialProps: { active: true },
    });
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    rerender({ active: false });
    const later = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(later);
    expect(later.defaultPrevented).toBe(false);
    unmount();
  });
});
