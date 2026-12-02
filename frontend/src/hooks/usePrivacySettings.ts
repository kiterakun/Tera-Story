import { useState, useCallback, useEffect } from 'react';
import { api } from '../services/api';
import type { PrivacySettingsData } from '../components/social/PrivacySettings';

const DEFAULT_PRIVACY: PrivacySettingsData = {
  profileVisibility: 'friends',
  storyVisibility: 'friends',
  achievementVisibility: 'friends',
  allowFriendRequests: true,
  showOnLeaderboard: true,
};

/**
 * Loads and saves the user's privacy settings via GET/PUT /user/privacy.
 * The server is the source of truth; this hook only mirrors it locally.
 */
export function usePrivacySettings() {
  const [settings, setSettings] = useState<PrivacySettingsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPrivacy = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.get('/user/privacy');
      // Merge over defaults so a partial server object never leaves a field undefined.
      setSettings({ ...DEFAULT_PRIVACY, ...res.data.data.privacySettings });
    } catch {
      setError('privacySettings.loadFailed');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPrivacy();
  }, [fetchPrivacy]);

  return { settings, isLoading, error, setSettings, refetch: fetchPrivacy };
}