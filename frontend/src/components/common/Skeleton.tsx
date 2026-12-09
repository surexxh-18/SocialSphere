import React from 'react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`cc-skeleton rounded-xl motion-reduce:animate-none ${className}`}
    />
  );
}

export function SkeletonGroup({
  label,
  children,
  className = '',
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={`animate-fade-in ${className}`}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function WelcomeSkeleton() {
  return (
    <SkeletonGroup label="Loading welcome page" className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="p-4 rounded-xl bg-cc-lightElevated dark:bg-cc-darkElevated border border-gray-200 dark:border-cc-darkBorder space-y-2.5"
          >
            <Skeleton className="w-5 h-5 rounded-md" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <Skeleton className="h-12 flex-1 rounded-xl" />
        <Skeleton className="h-12 flex-1 rounded-xl" />
      </div>
    </SkeletonGroup>
  );
}

export function AuthFormSkeleton({ fieldCount = 3 }: { fieldCount?: number }) {
  return (
    <SkeletonGroup label="Loading form" className="space-y-4">
      {Array.from({ length: fieldCount }, (_, i) => (
        <div key={i} className="space-y-1.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      ))}
      <Skeleton className="h-12 w-full rounded-xl mt-2" />
    </SkeletonGroup>
  );
}

export function DashboardSkeleton() {
  return (
    <SkeletonGroup label="Loading dashboard" className="space-y-6">
      <div className="rounded-3xl border border-gray-200 dark:border-cc-darkBorder bg-white dark:bg-cc-darkPanel p-5 sm:p-7 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-10 w-10 rounded-full" />
            <Skeleton className="h-10 w-10 rounded-full" />
            <Skeleton className="h-10 w-10 rounded-full" />
          </div>
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-52" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-gray-200 dark:border-cc-darkBorder bg-white dark:bg-cc-darkPanel p-5 space-y-4"
          >
            <Skeleton className="h-11 w-11 rounded-xl" />
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3.5 w-52 max-w-full" />
            <Skeleton className="h-10 w-28 rounded-xl" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 rounded-2xl border border-gray-200 dark:border-cc-darkBorder bg-white dark:bg-cc-darkPanel p-5 space-y-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-4 w-14" />
          </div>
          <div className="rounded-xl border border-gray-200 dark:border-cc-darkBorder bg-gray-50 dark:bg-cc-darkElevated p-4 flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-40 max-w-full" />
              <Skeleton className="h-3 w-56 max-w-full" />
            </div>
            <Skeleton className="h-8 w-16" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <div className="rounded-2xl border border-gray-200 dark:border-cc-darkBorder bg-white dark:bg-cc-darkPanel p-5 space-y-4">
          <Skeleton className="h-5 w-36" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 dark:border-cc-darkBorder bg-white dark:bg-cc-darkPanel p-5 space-y-4">
        <Skeleton className="h-5 w-32" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-48 max-w-full" />
            </div>
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}

export function MembersSkeleton() {
  return (
    <SkeletonGroup label="Loading circle members" className="space-y-6">
      <div className="rounded-3xl border border-gray-200 bg-white p-5 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-7">
        <div className="flex items-center gap-3.5">
          <Skeleton className="h-11 w-11 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-3.5 w-56 max-w-full" />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-gray-100 p-5 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-6">
        <div className="mb-4 space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-3.5 w-48 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-xl border border-gray-200 bg-white p-4 dark:border-cc-darkBorder dark:bg-cc-darkElevated">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-2 h-7 w-20" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-5 w-36" />
        </div>
        <Skeleton className="h-11 w-full rounded-xl sm:max-w-sm" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-5"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-28 max-w-full" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
            <Skeleton className="mt-4 h-3 w-24" />
            <div className="mt-4 flex gap-2 border-t border-gray-200 pt-4 dark:border-cc-darkBorder">
              <Skeleton className="h-10 flex-1 rounded-xl" />
              <Skeleton className="h-10 w-20 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}

export function ApprovalsSkeleton() {
  return (
    <SkeletonGroup label="Loading join requests" className="space-y-6">
      <div className="rounded-3xl border border-gray-200 bg-white p-5 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-7">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-36" />
              <Skeleton className="h-3.5 w-56 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>
        <Skeleton className="mt-5 h-3.5 w-48" />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-5"
          >
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="mt-3 h-8 w-12" />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-5 w-36" />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Skeleton className="h-11 w-full rounded-xl sm:w-80" />
          <Skeleton className="h-11 w-full rounded-xl sm:w-64" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-5"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32 max-w-full" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="mt-4 h-3 w-48 max-w-full" />
            <Skeleton className="mt-3 h-14 w-full rounded-xl" />
            <div className="mt-4 flex gap-2 border-t border-gray-200 pt-4 dark:border-cc-darkBorder">
              <Skeleton className="h-11 flex-1 rounded-xl sm:max-w-28" />
              <Skeleton className="h-11 flex-1 rounded-xl sm:max-w-28" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}

export function ConversationsListSkeleton() {
  return (
    <SkeletonGroup label="Loading conversations" className="p-3 space-y-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 px-1 py-1.5">
          <Skeleton className="w-10 h-10 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3 w-44" />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}

export function ChatPaneSkeleton() {
  return (
    <SkeletonGroup
      label="Loading conversation"
      className="flex h-full min-h-0 flex-col bg-white dark:bg-cc-darkPanel"
    >
      <div className="h-14 px-3 sm:px-5 border-b border-gray-200 dark:border-cc-darkBorder flex items-center gap-3 shrink-0">
        <Skeleton className="w-9 h-9 rounded-full shrink-0" />
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden px-3 sm:px-6 py-4 space-y-4">
        <div className="flex items-end gap-2">
          <Skeleton className="w-8 h-8 rounded-full shrink-0" />
          <div className="w-52 max-w-[75%] p-2.5 rounded-2xl space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-40 max-w-full" />
          </div>
        </div>
        <div className="flex justify-end">
          <div className="w-48 max-w-[75%] p-2.5 rounded-2xl space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
        <div className="flex items-end gap-2">
          <Skeleton className="w-8 h-8 rounded-full shrink-0" />
          <div className="w-52 max-w-[75%] p-2 rounded-2xl space-y-2">
            <Skeleton className="h-28 w-40 max-w-full rounded-xl" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
        <div className="flex justify-end">
          <Skeleton className="h-14 w-44 max-w-[75%] rounded-2xl" />
        </div>
      </div>
      <div className="p-2 sm:p-3 border-t border-gray-200 dark:border-cc-darkBorder flex items-center gap-2 shrink-0">
        <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0" />
        <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0" />
        <Skeleton className="h-10 flex-1 rounded-full" />
        <Skeleton className="w-10 h-10 rounded-full shrink-0" />
      </div>
    </SkeletonGroup>
  );
}

export function SettingsSkeleton() {
  return (
    <SkeletonGroup label="Loading settings" className="space-y-5">
      <div className="bg-white dark:bg-cc-darkPanel border border-gray-200 dark:border-cc-darkBorder rounded-2xl p-5 flex items-center justify-between">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-44" />
        </div>
        <Skeleton className="h-9 w-32 rounded-xl" />
      </div>
      <div className="bg-white dark:bg-cc-darkPanel border border-gray-200 dark:border-cc-darkBorder rounded-2xl p-5 space-y-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <div className="flex gap-2.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="w-8 h-8 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-10 w-32 rounded-xl" />
      </div>
    </SkeletonGroup>
  );
}

export function StickerPickerSkeleton() {
  return (
    <SkeletonGroup label="Loading stickers" className="grid grid-cols-5 gap-2">
      {Array.from({ length: 10 }).map((_, i) => (
        <Skeleton key={i} className="w-14 h-14 rounded-2xl mx-auto" />
      ))}
    </SkeletonGroup>
  );
}

