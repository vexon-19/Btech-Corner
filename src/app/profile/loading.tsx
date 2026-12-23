export default function ProfileLoadingSkeleton() {
  return (
    <div className="min-h-[82vh] border-b border-[var(--glass-stroke)] py-5 sm:py-10">
      <div className="mx-auto max-w-[1380px] space-y-5 px-4 sm:space-y-6 sm:px-8 lg:px-12">
        <div className="liquid-card overflow-hidden">
          <div className="liquid-skeleton h-24 w-full sm:h-48" />
          <div className="px-4 pb-5 sm:px-8 sm:pb-8">
            <div className="liquid-skeleton -mt-10 h-20 w-20 rounded-full border-4 border-[var(--glass-surface-strong)] sm:-mt-16 sm:h-32 sm:w-32" />
            <div className="liquid-skeleton mt-3 h-7 w-56 rounded-xl sm:mt-4 sm:h-8 sm:w-64" />
            <div className="liquid-skeleton mt-2 h-4 w-72 max-w-full rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className={
                idx === 4
                  ? 'liquid-skeleton col-span-2 h-24 rounded-2xl border border-[var(--glass-stroke)] sm:col-span-1 sm:h-32 sm:rounded-3xl'
                  : 'liquid-skeleton h-24 rounded-2xl border border-[var(--glass-stroke)] sm:h-32 sm:rounded-3xl'
              }
            />
          ))}
        </div>

        <div className="liquid-skeleton h-56 rounded-2xl border border-[var(--glass-stroke)] sm:h-80 sm:rounded-3xl" />
      </div>
    </div>
  );
}
