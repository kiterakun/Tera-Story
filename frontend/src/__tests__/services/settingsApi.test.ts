import { describe, expect, it, vi } from 'vitest';
import { api } from '../../services/api';
import { getSettings, updateSettings } from '../../services/settingsApi';
import { THEME_TO_WIRE } from '../../utils/themeBridge';
import { APP_THEMES } from '../../types/theme';

vi.mock('../../services/api', () => ({ api: { get: vi.fn(), put: vi.fn() } }));

describe('settings transport', () => {
  it.each(APP_THEMES)('roundtrips %s with a frozen wire value', async theme => {
    const settings = { language: 'vi', theme: THEME_TO_WIRE[theme] };
    vi.mocked(api.get).mockResolvedValueOnce({ data: { settings } });
    vi.mocked(api.put).mockResolvedValueOnce({ data: { settings } });
    expect((await getSettings()).theme).toBe(theme);
    expect((await updateSettings({ language: 'vi', theme })).theme).toBe(theme);
    expect(api.put).toHaveBeenLastCalledWith('/settings', settings);
  });
  it('does not reset the theme on language-only saves', async () => {
    vi.mocked(api.put).mockResolvedValueOnce({ data: { settings: { theme: 'dark' } } });
    await updateSettings({ language: 'en' });
    expect(api.put).toHaveBeenLastCalledWith('/settings', { language: 'en' });
  });
});
