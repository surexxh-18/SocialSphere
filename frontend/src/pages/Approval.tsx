import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  CircleCheck,
  CircleX,
  Clock3,
  FileText,
  LoaderCircle,
  Search,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Avatar } from '../components/common/Avatar';
import { MeshlyLogoMark } from '../components/common/MeshlyLogo';
import { ApprovalsSkeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { api, ApiClientError } from '../services/api';
import { getSocket } from '../services/socket';
import type { CircleDTO, JoinRequestDTO } from '../types';

type RequestFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

function formatRequestDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export function Approval() {
  const { membership } = useAuth();
  const [requests, setRequests] = useState<JoinRequestDTO[]>([]);
  const [circle, setCircle] = useState<CircleDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [filter, setFilter] = useState<RequestFilter>('PENDING');
  const [searchQuery, setSearchQuery] = useState('');

  const isAdmin = membership?.role === 'ADMIN';

  const loadRequests = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError(null);
    try {
      const [requestsResponse, circleResponse] = await Promise.all([
        api.listJoinRequests(),
        api.currentCircle(),
      ]);
      setRequests(requestsResponse.requests);
      setCircle(circleResponse.circle);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load join requests right now.'
      );
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
    const socket = getSocket();
    if (!socket) return;

    const onCreated = (data: { request: JoinRequestDTO }) => {
      setRequests((prev) => {
        if (prev.some((r) => r.id === data.request.id)) return prev;
        return [data.request, ...prev];
      });
      setSuccess(null);
    };
    const onMemberJoined = () => {
      void loadRequests(false);
    };

    socket.on('circle:request_created', onCreated);
    socket.on('circle:member_joined', onMemberJoined);
    return () => {
      socket.off('circle:request_created', onCreated);
      socket.off('circle:member_joined', onMemberJoined);
    };
  }, [loadRequests]);

  const handleDecision = async (requestId: string, action: 'approve' | 'reject') => {
    if (!isAdmin || busyId) return;
    const request = requests.find((item) => item.id === requestId);
    if (!request || request.status !== 'PENDING') return;

    if (
      action === 'reject' &&
      !window.confirm(`Reject the join request from ${request.displayName}?`)
    ) {
      return;
    }

    setBusyId(requestId);
    setBusyAction(action);
    setError(null);
    setSuccess(null);
    try {
      if (action === 'approve') {
        await api.approveJoinRequest(requestId);
      } else {
        await api.rejectJoinRequest(requestId);
      }
      setSuccess(
        `${request.displayName}'s request was ${action === 'approve' ? 'approved' : 'rejected'}.`
      );
      await loadRequests(false);
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : `Unable to ${action} this join request right now.`;
      setError(message);
      if (err instanceof ApiClientError && err.code === 'CIRCLE_FULL') {
        try {
          const response = await api.currentCircle();
          setCircle(response.circle);
        } catch (refreshError) {
          const refreshMessage =
            refreshError instanceof ApiClientError
              ? refreshError.message
              : 'Unable to refresh circle capacity.';
          setError(`${message} ${refreshMessage}`);
        }
      }
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const pending = requests.filter((r) => r.status === 'PENDING');
  const approved = requests.filter((r) => r.status === 'APPROVED');
  const rejected = requests.filter((r) => r.status === 'REJECTED');
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const filteredRequests = requests.filter((request) => {
    const matchesStatus = filter === 'ALL' || request.status === filter;
    const matchesText =
      !normalizedSearch ||
      request.displayName.toLocaleLowerCase().includes(normalizedSearch) ||
      request.username.toLocaleLowerCase().includes(normalizedSearch);
    return matchesStatus && matchesText;
  });
  const isCircleFull =
    circle !== null && circle.memberCount >= circle.maxMembers;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 animate-fade-in sm:py-8">
        {loading ? (
          <ApprovalsSkeleton />
        ) : (
          <>
            <header className="relative overflow-hidden rounded-3xl border border-gray-200 bg-white p-5 shadow-lg dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-7">
              <div
                aria-hidden="true"
                className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#197278]/20 blur-3xl"
              />
              <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3.5">
                  <MeshlyLogoMark className="h-11 w-11 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#197278] dark:text-[#54b9af]">
                      Meshly
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
                      Approvals
                    </h1>
                    <p className="mt-1 text-sm text-gray-500 dark:text-[#A7B5B3]">
                      Manage requests to join your private circle.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start rounded-full border border-[#197278]/25 bg-[#197278]/10 px-3.5 py-2 text-sm font-semibold text-gray-800 dark:text-white sm:self-center">
                  <Clock3 className="h-4 w-4 text-[#268D88]" />
                  <span>{pending.length} pending</span>
                </div>
              </div>
              <div className="relative mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 shrink-0 text-[#268D88]" />
                  <span className="truncate">{circle?.name ?? membership?.circleName}</span>
                </span>
                {circle && (
                  <span>
                    {circle.memberCount} / {circle.maxMembers} active members
                  </span>
                )}
              </div>
            </header>

            {error && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-600 dark:text-red-400"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void loadRequests()}
                  className="shrink-0 text-xs font-semibold underline"
                >
                  Retry
                </button>
              </div>
            )}

            {success && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-sm font-medium text-emerald-700 dark:text-emerald-300"
              >
                <CircleCheck className="h-4 w-4 shrink-0" />
                {success}
              </div>
            )}

            <section aria-label="Request summary" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#268D88]/30 bg-gradient-to-br from-[#197278] to-[#151C1B] p-4 text-white shadow-sm sm:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-white/75">Pending requests</p>
                  <Clock3 className="h-4 w-4 text-white/70" />
                </div>
                <p className="mt-3 text-3xl font-bold">{pending.length}</p>
              </div>
              <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                    Approved
                  </p>
                  <CircleCheck className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="mt-3 text-3xl font-bold text-gray-900 dark:text-white">
                  {approved.length}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                    Rejected
                  </p>
                  <CircleX className="h-4 w-4 text-red-500" />
                </div>
                <p className="mt-3 text-3xl font-bold text-gray-900 dark:text-white">
                  {rejected.length}
                </p>
              </div>
            </section>

            {circle && isCircleFull && pending.length > 0 && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-800 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">This circle is at capacity</p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-700 dark:text-amber-100/80">
                    {circle.memberCount} of {circle.maxMembers} active member slots are in use.
                    Approvals are unavailable until a slot opens. The server also rechecks
                    capacity when an approval is submitted.
                  </p>
                </div>
              </div>
            )}

            <section className="space-y-4">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#197278] dark:text-[#54b9af]">
                    Join requests
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-gray-900 dark:text-white">
                    Review requests
                  </h2>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div
                    role="tablist"
                    aria-label="Filter join requests"
                    className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1 dark:border-cc-darkBorder dark:bg-cc-darkPanel"
                  >
                    {(
                      [
                        ['ALL', 'All', requests.length],
                        ['PENDING', 'Pending', pending.length],
                        ['APPROVED', 'Approved', approved.length],
                        ['REJECTED', 'Rejected', rejected.length],
                      ] as const
                    ).map(([value, label, count]) => (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={filter === value}
                        onClick={() => setFilter(value)}
                        className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition sm:px-3 ${
                          filter === value
                            ? 'bg-[#197278]/15 text-[#197278] dark:text-[#54b9af]'
                            : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-cc-darkElevated'
                        }`}
                      >
                        {label}
                        <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] dark:bg-white/10">
                          {count}
                        </span>
                      </button>
                    ))}
                  </div>
                  <label className="flex h-11 w-full items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-gray-400 shadow-sm transition focus-within:border-[#268D88] focus-within:ring-2 focus-within:ring-[#268D88]/15 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:w-64">
                    <Search className="h-4 w-4 shrink-0" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Search people"
                      aria-label="Search requests by display name or username"
                      className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-white dark:placeholder:text-gray-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear request search"
                        className="rounded-full p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-cc-darkElevated dark:hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </label>
                </div>
              </div>

              {filteredRequests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-10 text-center dark:border-cc-darkBorder dark:bg-cc-darkPanel">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#197278]/10 text-[#197278] dark:text-[#54b9af]">
                    {normalizedSearch ? (
                      <Search className="h-5 w-5" />
                    ) : (
                      <ShieldCheck className="h-5 w-5" />
                    )}
                  </div>
                  <h3 className="mt-3 font-semibold text-gray-900 dark:text-white">
                    {normalizedSearch
                      ? 'No matching requests'
                      : filter === 'PENDING'
                        ? "You're all caught up"
                        : filter === 'ALL'
                          ? 'No join requests yet'
                          : `No ${filter.toLocaleLowerCase()} requests`}
                  </h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    {normalizedSearch
                      ? 'Try another display name or username.'
                      : filter === 'PENDING'
                        ? 'New requests to join your circle will appear here.'
                        : 'There are no requests in this view.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {filteredRequests.map((request) => {
                    const requestedAt = formatRequestDate(request.createdAt);
                    const isPending = request.status === 'PENDING';
                    const isBusy = busyId === request.id;
                    return (
                      <article
                        key={request.id}
                        className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition duration-200 hover:border-[#268D88]/50 hover:shadow-md dark:border-cc-darkBorder dark:bg-[#151C1B] sm:p-5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <Avatar
                            name={request.displayName}
                            color={request.avatarColor}
                            size="lg"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate text-sm font-bold text-gray-900 dark:text-white">
                                {request.displayName}
                              </h3>
                              {!isPending && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    request.status === 'APPROVED'
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-red-500/10 text-red-600 dark:text-red-300'
                                  }`}
                                >
                                  {request.status === 'APPROVED' ? (
                                    <CircleCheck className="h-3 w-3" />
                                  ) : (
                                    <CircleX className="h-3 w-3" />
                                  )}
                                  {request.status.toLocaleLowerCase()}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-[#A7B5B3]">
                              @{request.username}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500 dark:text-gray-400">
                          {requestedAt && (
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays className="h-3.5 w-3.5 text-[#268D88]" />
                              Requested {requestedAt}
                            </span>
                          )}
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 shrink-0 text-[#268D88]" />
                            <span className="truncate">{circle?.name ?? membership?.circleName}</span>
                          </span>
                        </div>

                        {request.note && (
                          <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-cc-darkBorder dark:bg-[#0c1211]">
                            <p className="mb-1 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                              <FileText className="h-3 w-3" />
                              Note
                            </p>
                            <p className="whitespace-pre-wrap break-words text-sm text-gray-700 dark:text-gray-200">
                              {request.note}
                            </p>
                          </div>
                        )}

                        {isPending && (
                          <div className="mt-4 border-t border-gray-100 pt-4 dark:border-cc-darkBorder">
                            {isCircleFull && (
                              <p className="mb-3 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-200">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                Approval is unavailable while this circle is full.
                              </p>
                            )}
                            {isAdmin && (
                              <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                                <button
                                  type="button"
                                  disabled={Boolean(busyId) || isCircleFull}
                                  onClick={() => void handleDecision(request.id, 'approve')}
                                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#197278] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#268D88] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-28"
                                >
                                  {isBusy && busyAction === 'approve' ? (
                                    <LoaderCircle className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-4 w-4" />
                                  )}
                                  {isBusy && busyAction === 'approve' ? 'Approving…' : 'Approve'}
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(busyId)}
                                  onClick={() => void handleDecision(request.id, 'reject')}
                                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-600 transition hover:bg-red-500/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-300 sm:min-w-28"
                                >
                                  {isBusy && busyAction === 'reject' ? (
                                    <LoaderCircle className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <XCircle className="h-4 w-4" />
                                  )}
                                  {isBusy && busyAction === 'reject' ? 'Rejecting…' : 'Reject'}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

