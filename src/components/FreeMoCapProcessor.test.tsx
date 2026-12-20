import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FreeMoCapProcessor from './FreeMoCapProcessor';

vi.mock('./Motion3DViewer', () => ({
  default: () => <div>3D viewer</div>,
}));

describe('FreeMoCapProcessor', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows setup instructions when the backend is offline', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Failed to fetch')),
    );

    render(<FreeMoCapProcessor />);

    expect(await screen.findByText(/FreeMoCap service is not running/i)).toBeInTheDocument();
    expect(screen.getByText(/python freemocap\/run_api.py/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument();
  });

  it('exposes live, upload, and import capture modes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: 'healthy',
          freemocap_available: true,
          processor_ready: true,
          version: '0.3.0',
          mediapipe_available: true,
        }),
      }),
    );

    render(<FreeMoCapProcessor />);

    expect(await screen.findByText(/Backend ready/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /live webcams/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /upload videos/i }));
    expect(screen.getByText(/Upload multi-angle videos/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /import outputs/i }));
    expect(screen.getByText(/Import existing FreeMoCap outputs/i)).toBeInTheDocument();
  });

  it('imports a JSON session in the browser', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Failed to fetch')),
    );

    render(<FreeMoCapProcessor />);
    await screen.findByText(/FreeMoCap service is not running/i);

    await userEvent.click(screen.getByRole('button', { name: /import outputs/i }));
    const file = new File(
      [
        JSON.stringify({
          session_id: 'imported-session',
          fps: 30,
          duration_seconds: 1,
          frames: [
            {
              frame_number: 0,
              timestamp: 0,
              joints: { left_hip: { x: 0.1, y: 0.9, z: 0, confidence: 1 } },
            },
          ],
        }),
      ],
      'session.json',
      { type: 'application/json' },
    );

    const input = screen.getByTestId('freemocap-import-input') as HTMLInputElement;
    await userEvent.upload(input, file);
    expect(await screen.findByText('session.json')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /import skeletal trajectories/i }));

    await waitFor(() => {
      expect(screen.getByText(/3D skeletal tracking complete/i)).toBeInTheDocument();
    });
  });
});
