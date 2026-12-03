import { useState, useEffect, useRef } from 'react';
import { useFriends } from '../hooks/useFriends';
import { usePrivacySettings } from '../hooks/usePrivacySettings';
import { Spinner, Button, Modal, ModalBody, ModalFooter } from '../design-system';
import { showSuccess, showError } from '../lib/toast';
import type { FriendUser, FriendRequest } from '../services/friendsApi';
import { LevelBadge } from '../components/progression/LevelBadge';
import { LeaderboardWidget } from '../components/social/LeaderboardWidget';
import { PrivacySettings } from '../components/social/PrivacySettings';
import { UserPlus, UserCheck, UserX, ShieldBan, Search, Clock, Ban, Trophy, Lock } from 'lucide-react';
import { useTranslation } from '../i18n';

type Tab = 'friends' | 'requests' | 'blocked' | 'board' | 'privacy';

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

function FriendCard({
  user,
  action,
  actionLabel,
  actionIcon: ActionIcon,
  destructive,
  primary,
}: {
  user: FriendUser;
  action: () => void;
  actionLabel: string;
  actionIcon: React.FC<{ size?: number }>;
  destructive?: boolean;
  primary?: boolean;
}) {
  const nameToUse = user.displayName || user.username || '?';
  const initial = nameToUse.charAt(0).toUpperCase();

  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-accent/40 transition-colors">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-bold text-ink-2">
        {user.avatar ? (
          <img src={user.avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
        ) : (
          <span aria-hidden="true">{initial}</span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-ink truncate">{nameToUse}</p>
        <p className="text-xs text-ink-2">@{user.username}</p>
      </div>
      <LevelBadge level={user.level} size="sm" />
      <Button
        variant={destructive ? 'ghost' : primary ? 'primary' : 'secondary'}
        size="sm"
        onClick={action}
        leftIcon={<ActionIcon size={14} />}
        className={destructive ? 'text-ink-2 hover:text-danger shrink-0' : 'shrink-0'}
      >
        {actionLabel}
      </Button>
    </div>
  );
}

function RequestCard({
  request,
  isIncoming,
  onAccept,
  onReject,
}: {
  request: FriendRequest;
  isIncoming: boolean;
  onAccept: () => void;
  onReject: () => void;
}) {
  const t = useTranslation();
  const user = request.user;
  const nameToUse = user.displayName || user.username || '?';
  const initial = nameToUse.charAt(0).toUpperCase();

  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-accent/40 transition-colors">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-bold text-ink-2">
        {user.avatar ? (
          <img src={user.avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
        ) : (
          <span aria-hidden="true">{initial}</span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-ink truncate">{nameToUse}</p>
        <p className="text-xs text-ink-2">
          {isIncoming ? t.friends.wantsToFriend : t.friends.sentRequest}
        </p>
      </div>
      <LevelBadge level={user.level} size="sm" />
      <div className="flex items-center gap-1.5 shrink-0">
        {isIncoming && (
          <Button variant="primary" size="sm" onClick={onAccept} leftIcon={<UserCheck size={14} />}>
            {t.friends.accept}
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onReject} leftIcon={<UserX size={14} />}>
          {isIncoming ? t.friends.reject : t.friends.cancel}
        </Button>
      </div>
    </div>
  );
}

export default function FriendsPage() {
  const t = useTranslation();
  const {
    friends,
    blockedUsers,
    requests,
    searchResults,
    isLoading,
    isSearching,
    error,
    fetchFriends,
    sendRequest,
    acceptRequest,
    rejectRequest,
    blockUser,
    unblockUser,
    searchUsers,
  } = useFriends();

  const privacy = usePrivacySettings();

  const [activeTab, setActiveTab] = useState<Tab>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const prevDebouncedRef = useRef('');

  // Confirm dialog state for destructive friend actions.
  const [confirm, setConfirm] = useState<
    | { kind: 'block' | 'unblock'; userId: string; name: string }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const debouncedQuery = useDebounce(searchQuery, 300);

  useEffect(() => {
    const run = async () => {
      // Query empty → clear results, keep dropdown open
      if (searchQuery.trim().length === 0) {
        searchUsers('');
        prevDebouncedRef.current = '';
        return;
      }
      // Debounce hasn't caught up yet
      if (debouncedQuery.trim().length < 3) {
        return;
      }
      // Skip duplicate searches for same query
      if (debouncedQuery === prevDebouncedRef.current) {
        return;
      }
      prevDebouncedRef.current = debouncedQuery;
      await searchUsers(debouncedQuery);
    };
    run();
  }, [debouncedQuery, searchQuery, searchUsers]);

  const handleSendRequest = async (username: string) => {
    try {
      await sendRequest(username);
      showSuccess(t.friends.requestSent);
      setSearchQuery('');
    } catch {
      showError(t.friends.failedToSend);
    }
  };

  const handleAccept = async (requestId: string) => {
    try {
      await acceptRequest(requestId);
      showSuccess(t.friends.requestAccept);
    } catch {
      showError(t.friends.failedToAccept);
    }
  };

  const handleReject = async (requestId: string) => {
    try {
      await rejectRequest(requestId);
      showSuccess(t.friends.requestReject);
    } catch {
      showError(t.friends.failedToReject);
    }
  };

  const openBlockConfirm = (user: FriendUser) => {
    setConfirm({ kind: 'block', userId: user._id, name: user.displayName || user.username });
  };

  const openUnblockConfirm = (user: FriendUser) => {
    setConfirm({ kind: 'unblock', userId: user._id, name: user.displayName || user.username });
  };

  const handleConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      if (confirm.kind === 'block') {
        await blockUser(confirm.userId);
        showSuccess(t.friends.blockedAction);
      } else {
        await unblockUser(confirm.userId);
        showSuccess(t.friends.unblocked);
      }
      setConfirm(null);
    } catch {
      showError(confirm.kind === 'block' ? t.friends.failedToBlock : t.friends.failedToUnblock);
      setConfirmBusy(false);
    }
  };

  const tabs: { id: Tab; label: string; count?: number; icon?: React.FC<{ size?: number }> }[] = [
    { id: 'friends', label: t.friends.title, count: friends.length },
    { id: 'requests', label: t.friends.incoming, count: requests.incoming.length },
    { id: 'blocked', label: t.friends.blocked, icon: ShieldBan, count: blockedUsers.length },
    { id: 'board', label: t.friends.leaderboardTab, icon: Trophy },
    { id: 'privacy', label: t.friends.privacyTab, icon: Lock },
  ];

  const hasSearchQuery = searchQuery.trim().length > 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <header className="mb-6">
        <h1 className="text-2xl font-display text-ink">{t.friends.title}</h1>
      </header>

      {/* Search */}
      <div className="relative mb-6">
        <label htmlFor="friends-search" className="sr-only">{t.friends.searchPlaceholder}</label>
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input
          id="friends-search"
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.friends.searchPlaceholder}
          className="w-full min-h-[44px] rounded-xl border border-line bg-surface py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-ink-2 focus:border-accent/50 focus:ring-1 focus:ring-accent/30 outline-none transition-all"
        />
        {isSearching && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <Spinner size="sm" className="h-4 w-4 border-2 border-accent border-t-transparent rounded-full" />
          </div>
        )}
      </div>

      {hasSearchQuery ? (
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink uppercase tracking-wider">
              {t.friends.searchResults}
            </h2>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-medium text-ink-2 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
            >
              {t.worldCreate.cancel}
            </button>
          </div>

          {isSearching ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Spinner size="md" className="h-6 w-6 border-2 border-accent border-t-transparent rounded-full mb-3" />
              <p className="text-sm text-ink-2">{t.friends.searching}</p>
            </div>
          ) : debouncedQuery.length < 3 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center border border-line rounded-xl bg-surface">
              <Search size={40} className="text-ink-2 mb-3" aria-hidden="true" />
              <p className="text-sm text-ink-2">{t.friends.minChars}</p>
            </div>
          ) : searchResults.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center border border-line rounded-xl bg-surface">
              <UserX size={40} className="text-ink-2 mb-3" aria-hidden="true" />
              <p className="text-sm text-ink-2">{t.friends.noPlayers}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {searchResults.map((user) => (
                <FriendCard
                  key={user._id}
                  user={user}
                  action={() => handleSendRequest(user.username)}
                  actionLabel={t.friends.addFriend}
                  actionIcon={UserPlus}
                  primary
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div role="tablist" aria-label={t.friends.title} className="flex gap-1 rounded-xl bg-surface p-1 mb-4 border border-line overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`friends-tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  aria-controls={`friends-panel-${tab.id}`}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-1 items-center justify-center gap-1.5 min-h-[40px] rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                    activeTab === tab.id
                      ? 'bg-surface-2 text-ink'
                      : 'text-ink-2 hover:text-ink hover:bg-surface-2'
                  }`}
                >
                  {Icon && <Icon size={14} />}
                  {tab.label}
                  {tab.count !== undefined && tab.count > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      activeTab === tab.id ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-ink-2'
                    }`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Content */}
          {error ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p role="alert" className="text-sm text-danger mb-3">{error === 'loadFailed' ? t.friends.loadFailed : error}</p>
              <Button variant="secondary" size="sm" onClick={fetchFriends}>
                {t.gallery.retry}
              </Button>
            </div>
          ) : isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <UserPlus size={40} className="text-ink-2 mb-3" aria-hidden="true" />
              <p className="text-sm text-ink-2">{t.friends.noFriends}</p>
              <Spinner size="sm" className="mt-4 h-5 w-5 border-2 border-accent border-t-transparent rounded-full" />
            </div>
          ) : activeTab === 'friends' ? (
            <div role="tabpanel" id="friends-panel-friends" aria-labelledby="friends-tab-friends">
              {friends.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <UserPlus size={40} className="text-ink-2 mb-3" aria-hidden="true" />
                  <p className="text-sm text-ink-2">{t.friends.noFriends}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {friends.map((friend) => (
                    <FriendCard
                      key={friend._id}
                      user={friend}
                      action={() => openBlockConfirm(friend)}
                      actionLabel={t.friends.block}
                      actionIcon={UserX}
                      destructive
                    />
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === 'requests' ? (
            <div role="tabpanel" id="friends-panel-requests" aria-labelledby="friends-tab-requests">
              {requests.incoming.length === 0 && requests.outgoing.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Clock size={40} className="text-ink-2 mb-3" aria-hidden="true" />
                  <p className="text-sm text-ink-2">{t.friends.noRequests}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {requests.incoming.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-ink-2 mb-2 uppercase tracking-wider">
                        {t.friends.incoming} ({requests.incoming.length})
                      </p>
                      <div className="space-y-2">
                        {requests.incoming.map((req) => (
                          <RequestCard
                            key={req.requestId}
                            request={req}
                            isIncoming
                            onAccept={() => handleAccept(req.requestId)}
                            onReject={() => handleReject(req.requestId)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {requests.outgoing.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-ink-2 mb-2 uppercase tracking-wider">
                        {t.friends.outgoing} ({requests.outgoing.length})
                      </p>
                      <div className="space-y-2">
                        {requests.outgoing.map((req) => (
                          <RequestCard
                            key={req.requestId}
                            request={req}
                            isIncoming={false}
                            onAccept={() => {}}
                            onReject={() => handleReject(req.requestId)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeTab === 'blocked' ? (
            <div role="tabpanel" id="friends-panel-blocked" aria-labelledby="friends-tab-blocked">
              {blockedUsers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Ban size={40} className="text-ink-2 mb-3" aria-hidden="true" />
                  <p className="text-sm text-ink-2">{t.friends.noBlocked}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {blockedUsers.map((blocked) => (
                    <FriendCard
                      key={blocked._id}
                      user={blocked}
                      action={() => openUnblockConfirm(blocked)}
                      actionLabel={t.friends.unblock}
                      actionIcon={UserCheck}
                      primary
                    />
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === 'board' ? (
            <div role="tabpanel" id="friends-panel-board" aria-labelledby="friends-tab-board">
              <LeaderboardWidget />
            </div>
          ) : (
            <div role="tabpanel" id="friends-panel-privacy" aria-labelledby="friends-tab-privacy">
              {privacy.isLoading ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Spinner size="md" className="h-6 w-6 border-2 border-accent border-t-transparent rounded-full" />
                </div>
              ) : privacy.error ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <p role="alert" className="text-sm text-danger mb-3">
                    {t.privacySettings.loadFailed}
                  </p>
                  <Button variant="secondary" size="sm" onClick={privacy.refetch}>
                    {t.gallery.retry}
                  </Button>
                </div>
              ) : privacy.settings ? (
                <PrivacySettings settings={privacy.settings} onUpdate={privacy.setSettings} />
              ) : null}
            </div>
          )}
        </>
      )}

      {/* Block / unblock confirmation — focus trapped via Modal primitive. */}
      <Modal
        open={confirm !== null}
        onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.kind === 'block' ? t.friends.blockConfirmTitle : t.friends.unblockConfirmTitle}
      >
        <ModalBody>
          <p className="text-sm text-ink-2">
            {(confirm?.kind === 'block' ? t.friends.blockConfirmMsg : t.friends.unblockConfirmMsg)
              .replace('{name}', confirm?.name ?? '')}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setConfirm(null)} disabled={confirmBusy}>
            {t.characterCreate.cancel}
          </Button>
          <Button
            variant={confirm?.kind === 'block' ? 'danger' : 'primary'}
            size="sm"
            onClick={handleConfirm}
            disabled={confirmBusy}
          >
            {confirm?.kind === 'block' ? t.friends.blockConfirmAction : t.friends.unblockConfirmAction}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}