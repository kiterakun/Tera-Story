import { useState, useEffect, useRef } from 'react';
import {
  UserPlus,
  UserCheck,
  UserX,
  ShieldBan,
  Search,
  Clock,
  Ban,
  Trophy,
  Lock,
  type LucideIcon,
} from 'lucide-react';
import { useFriends } from '../hooks/useFriends';
import { usePrivacySettings } from '../hooks/usePrivacySettings';
import { Spinner, Button, Card, Modal, ModalBody, ModalFooter } from '../design-system';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { showSuccess, showError } from '../lib/toast';
import type { FriendUser, FriendRequest } from '../services/friendsApi';
import { LevelBadge } from '../components/progression/LevelBadge';
import { LeaderboardWidget } from '../components/social/LeaderboardWidget';
import { PrivacySettings } from '../components/social/PrivacySettings';
import { useTranslation } from '../i18n';
import '../components/journal/journal.css';

type Tab = 'friends' | 'requests' | 'blocked' | 'board' | 'privacy';

const FILTER_TAB_BASE =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

/** Avatar + name + secondary line, shared by friend, request and search rows. */
function PersonIdentity({
  user,
  hint,
  unknownLabel,
}: {
  user: FriendUser;
  hint: string;
  unknownLabel: string;
}) {
  const nameToUse = user.displayName || user.username || unknownLabel;
  const initial = nameToUse.charAt(0).toUpperCase();

  return (
    <>
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 font-display text-sm font-semibold text-ink-2">
        {user.avatar ? (
          <img src={user.avatar} alt="" className="h-11 w-11 rounded-full object-cover" />
        ) : (
          <span aria-hidden="true">{initial}</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-base font-medium text-ink">{nameToUse}</p>
        <p className="truncate text-xs text-ink-2">{hint}</p>
      </div>
    </>
  );
}

/** Token-only quiet panel for every empty state. */
function EmptyPanel({ icon: Icon, message }: { icon: LucideIcon; message: string }) {
  return (
    <Card variant="quiet" className="rd-card flex flex-col items-center justify-center py-16 text-center">
      <Icon size={36} className="mb-3 text-ink-2" aria-hidden="true" />
      <p className="text-sm text-ink-2">{message}</p>
    </Card>
  );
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
  const t = useTranslation();

  return (
    <div className="flex flex-wrap items-center gap-3 rd-card border border-line bg-surface px-4 py-3.5 transition-colors duration-fast hover:border-accent/40 sm:flex-nowrap">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <PersonIdentity
          user={user}
          hint={`@${user.username}`}
          unknownLabel={t.worldCreate.unnamed}
        />
      </div>
      <div className="flex shrink-0 items-center gap-2.5 ml-auto">
        <LevelBadge level={user.level} size="sm" />
        <Button
          variant={destructive ? 'ghost' : primary ? 'primary' : 'secondary'}
          size="sm"
          onClick={action}
          leftIcon={<ActionIcon size={14} />}
          className={destructive ? 'shrink-0 text-ink-2 hover:text-danger' : 'shrink-0'}
        >
          {actionLabel}
        </Button>
      </div>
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
  onAccept?: () => void;
  onReject: () => void;
}) {
  const t = useTranslation();
  const user = request.user;

  return (
    <div className="flex flex-wrap items-center gap-3 rd-card border border-line bg-surface px-4 py-3.5 transition-colors duration-fast hover:border-accent/40 sm:flex-nowrap">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <PersonIdentity
          user={user}
          hint={isIncoming ? t.friends.wantsToFriend : t.friends.sentRequest}
          unknownLabel={t.worldCreate.unnamed}
        />
      </div>
      <div className="flex shrink-0 items-center gap-2 ml-auto">
        <LevelBadge level={user.level} size="sm" />
        {isIncoming && onAccept && (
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
  const genericError = t.errors?.somethingWentWrong ?? t.friends.loadFailed ?? '';

  const [confirm, setConfirm] = useState<
    | { kind: 'block' | 'unblock'; userId: string; name: string }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const debouncedQuery = useDebounce(searchQuery, 300);

  useEffect(() => {
    const run = async () => {
      if (searchQuery.trim().length === 0) {
        searchUsers('');
        prevDebouncedRef.current = '';
        return;
      }
      if (debouncedQuery.trim().length < 3) {
        return;
      }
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
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-8 border-b border-line pb-6">
        <h1 className="font-display text-3xl font-medium tracking-tight text-ink sm:text-5xl">
          {t.friends.title}
        </h1>
      </header>

      {/* Player search bar */}
      <div className="relative mb-6">
        <label htmlFor="friends-search" className="sr-only">{t.friends.searchPlaceholder}</label>
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input
          id="friends-search"
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.friends.searchPlaceholder}
          className="min-h-[44px] w-full rd-control border border-line bg-surface py-2 pl-10 pr-10 text-base text-ink placeholder:text-ink-2 transition-colors duration-fast ease-standard focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:text-sm"
        />
        {isSearching && (
          <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
            <Spinner size="sm" />
          </div>
        )}
      </div>

      {hasSearchQuery ? (
        <div>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-2">
              {t.friends.searchResults}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setSearchQuery('')}>
              {t.worldCreate.cancel}
            </Button>
          </div>

          {isSearching ? (
            <Card variant="quiet" className="rd-card flex flex-col items-center justify-center py-16 text-center">
              <Spinner size="md" />
              <p className="mt-3 text-sm text-ink-2">{t.friends.searching}</p>
            </Card>
          ) : debouncedQuery.length < 3 ? (
            <EmptyPanel icon={Search} message={t.friends.minChars} />
          ) : searchResults.length === 0 ? (
            <EmptyPanel icon={UserX} message={t.friends.noPlayers} />
          ) : (
            <div className="space-y-2.5">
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
          {/* Section tab strip */}
          <div role="tablist" aria-label={t.friends.title} className="mb-6 flex flex-wrap items-center gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`friends-tab-${tab.id}`}
                  aria-selected={active}
                  aria-controls={`friends-panel-${tab.id}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  className={`${FILTER_TAB_BASE} ${
                    active
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface text-ink-2 hover:border-ink-2 hover:text-ink'
                  }`}
                >
                  {Icon && <Icon size={14} />}
                  <span>{tab.label}</span>
                  {tab.count !== undefined && tab.count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                        active ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-ink-2'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {error ? (
            <Card variant="quiet" className="rd-card flex flex-col items-center justify-center py-16 text-center">
              <p role="alert" className="mb-3 text-sm text-ink-2">{genericError}</p>
              {error !== 'loadFailed' && <p className="mb-3 text-xs text-ink-2">{error}</p>}
              <Button variant="secondary" size="sm" onClick={fetchFriends}>
                {t.gallery.retry}
              </Button>
            </Card>
          ) : isLoading ? (
            <div role="status" aria-label={t.friends.title}>
              <LoadingSkeleton variant="card-grid" count={4} />
            </div>
          ) : activeTab === 'friends' ? (
            <div role="tabpanel" id="friends-panel-friends" aria-labelledby="friends-tab-friends">
              {friends.length === 0 ? (
                <EmptyPanel icon={UserPlus} message={t.friends.noFriends} />
              ) : (
                <div className="space-y-2.5">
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
                <EmptyPanel icon={Clock} message={t.friends.noRequests} />
              ) : (
                <div className="space-y-6">
                  {requests.incoming.length > 0 && (
                    <div>
                      <p className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-ink-2 tabular-nums">
                        {t.friends.incoming} ({requests.incoming.length})
                      </p>
                      <div className="space-y-2.5">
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
                      <p className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-ink-2 tabular-nums">
                        {t.friends.outgoing} ({requests.outgoing.length})
                      </p>
                      <div className="space-y-2.5">
                        {requests.outgoing.map((req) => (
                          <RequestCard
                            key={req.requestId}
                            request={req}
                            isIncoming={false}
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
                <EmptyPanel icon={Ban} message={t.friends.noBlocked} />
              ) : (
                <div className="space-y-2.5">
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
                <Card variant="quiet" className="rd-card flex flex-col items-center justify-center py-16 text-center">
                  <Spinner size="md" />
                </Card>
              ) : privacy.error ? (
                <Card variant="quiet" className="rd-card flex flex-col items-center justify-center py-16 text-center">
                  <p role="alert" className="mb-3 text-sm text-ink-2">
                    {t.errors?.somethingWentWrong ?? t.privacySettings.loadFailed}
                  </p>
                  <Button variant="secondary" size="sm" onClick={privacy.refetch}>
                    {t.gallery.retry}
                  </Button>
                </Card>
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
          <p className="text-sm leading-relaxed text-ink-2">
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
