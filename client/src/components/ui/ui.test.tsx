import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { ThemeProvider } from '@/lib/theme';
import {
  Button,
  DataTable,
  FolderTabs,
  Modal,
  PasswordInput,
  StatusPill,
  ThemeToggle,
} from './index';

describe('Office Pulse UI primitives', () => {
  it('toggles password visibility shutter and warns on Caps Lock', async () => {
    const user = userEvent.setup();
    render(<PasswordInput aria-label="Password" defaultValue="secret123" />);

    const input = screen.getByLabelText('Password') as HTMLInputElement;
    expect(input.type).toBe('password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Simulate keydown with CapsLock modifier state
    const capsEvent = new KeyboardEvent('keydown', { key: 'A', bubbles: true });
    Object.defineProperty(capsEvent, 'getModifierState', {
      value: (mod: string) => mod === 'CapsLock',
    });
    act(() => {
      input.dispatchEvent(capsEvent);
    });

    expect(await screen.findByText('Caps Lock is on')).toBeInTheDocument();
  });

  it('always renders an icon alongside status text', () => {
    render(<StatusPill tone="success" label="Approved" />);
    const pill = screen.getByText('Approved').parentElement;
    expect(pill).toBeTruthy();
    expect(pill?.querySelector('svg')).toBeTruthy();
  });

  it('supports keyboard navigation across FolderTabs', async () => {
    const user = userEvent.setup();
    render(
      <FolderTabs
        ariaLabel="Employee folder"
        items={[
          { id: 'one', label: 'Personal', content: <p>Personal panel</p> },
          { id: 'two', label: 'Job', content: <p>Job panel</p> },
          { id: 'three', label: 'Docs', content: <p>Docs panel</p> },
        ]}
      />,
    );

    const firstTab = screen.getByRole('tab', { name: 'Personal' });
    firstTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Job' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Job panel')).toBeInTheDocument();

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Docs' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(firstTab).toHaveAttribute('aria-selected', 'true');
  });

  it('opens and closes Modal with Escape', async () => {
    const user = userEvent.setup();
    function Wrapper() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Launch</Button>
          <Modal open={open} onClose={() => setOpen(false)} title="Test Sheet">
            <p>Inside sheet</p>
          </Modal>
        </>
      );
    }

    render(<Wrapper />);
    await user.click(screen.getByRole('button', { name: 'Launch' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Test Sheet')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('renders loading, empty, error, and populated states in DataTable', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const columns = [{ key: 'id', header: 'ID', render: (r: { id: string }) => r.id }];

    const { rerender } = render(
      <DataTable caption="Items" columns={columns} rows={[]} rowKey={(r) => r.id} loading />,
    );
    expect(screen.getByLabelText('Loading Items')).toBeInTheDocument();

    rerender(
      <DataTable
        caption="Items"
        columns={columns}
        rows={[]}
        rowKey={(r) => r.id}
        emptyTitle="Nothing here"
      />,
    );
    expect(screen.getByText('Nothing here')).toBeInTheDocument();

    rerender(
      <DataTable
        caption="Items"
        columns={columns}
        rows={[]}
        rowKey={(r) => r.id}
        error="Failed request"
        onRetry={onRetry}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <DataTable caption="Items" columns={columns} rows={[{ id: 'OP-1' }]} rowKey={(r) => r.id} />,
    );
    expect(screen.getByText('OP-1')).toBeInTheDocument();
  });

  it('toggles light and dark theme attribute on document root', async () => {
    const user = userEvent.setup();
    document.documentElement.setAttribute('data-theme', 'light');
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});
