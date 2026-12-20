export default function ProfileLoadingSkeleton() {
  return (
    <div className="min-h-[82vh] border-b border-[var(--glass-stroke)] py-8 sm:py-10">
      <div className="mx-auto max-w-[1380px] space-y-6 px-5 sm:px-8 lg:px-12">
        <div className="liquid-card overflow-hidden">
          <div className="liquid-skeleton h-36 w-full sm:h-48" />
          <div className="px-6 pb-8 sm:px-8">
            <div className="liquid-skeleton -mt-14 h-28 w-28 rounded-full border-4 border-[var(--glass-surface-strong)] sm:-mt-16 sm:h-32 sm:w-32" />
            <div className="liquid-skeleton mt-4 h-8 w-64 rounded-xl" />
            <div className="liquid-skeleton mt-2 h-4 w-80 max-w-full rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="liquid-skeleton h-32 rounded-3xl border border-[var(--glass-stroke)]"
            />
          ))}
        </div>

        <div className="liquid-skeleton h-80 rounded-3xl border border-[var(--glass-stroke)]" />
      </div>
    </div>
  );
}
