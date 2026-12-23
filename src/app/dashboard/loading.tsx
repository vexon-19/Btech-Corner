export default function DashboardLoadingSkeleton() {
  return (
    <div className="mx-auto max-w-[1380px] px-4 py-5 sm:px-8 sm:py-8 lg:px-12">
      <div className="grid grid-cols-1 gap-5 sm:gap-8 lg:grid-cols-12">
        {/* Sidebar Skeleton */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="liquid-card space-y-4 p-5">
            <div className="flex items-center gap-3 border-b border-[var(--glass-stroke)] pb-4">
              <div className="liquid-skeleton h-11 w-11 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="liquid-skeleton h-4 w-28 rounded-lg" />
                <div className="liquid-skeleton h-3 w-20 rounded-lg" />
              </div>
            </div>
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="liquid-skeleton h-9 w-full rounded-xl" />
              ))}
            </div>
          </div>
        </aside>

        {/* Main Workspace Skeleton */}
        <div className="space-y-4 sm:space-y-6 lg:col-span-9">
          <div className="liquid-card space-y-4 p-4 sm:space-y-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-4 sm:gap-4 sm:pb-5">
              <div className="space-y-2">
                <div className="liquid-skeleton h-3 w-32 rounded-full" />
                <div className="liquid-skeleton h-7 w-52 max-w-full rounded-xl sm:h-8 sm:w-64" />
              </div>
              <div className="flex gap-2">
                <div className="liquid-skeleton h-10 w-28 rounded-full sm:w-36" />
                <div className="liquid-skeleton h-10 w-24 rounded-full sm:w-32" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="liquid-skeleton h-20 rounded-2xl" />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <div className="liquid-card space-y-3 p-6">
                <div className="liquid-skeleton h-5 w-44 rounded-lg" />
                <div className="liquid-skeleton h-24 rounded-2xl" />
                <div className="liquid-skeleton h-24 rounded-2xl" />
              </div>
            </div>
            <div className="space-y-6 lg:col-span-4">
              <div className="liquid-card space-y-3 p-6">
                <div className="liquid-skeleton h-5 w-36 rounded-lg" />
                <div className="liquid-skeleton h-32 rounded-2xl" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
