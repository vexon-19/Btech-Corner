export default function ResourcesLoadingSkeleton() {
  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-6 sm:py-14 lg:py-20">
      <div className="mx-auto max-w-[1380px] space-y-5 px-4 sm:space-y-8 sm:px-8 lg:px-12">
        <div className="space-y-2.5 border-b border-[var(--glass-stroke)] pb-5 sm:space-y-3 sm:pb-8">
          <div className="liquid-skeleton h-6 w-36 rounded-full" />
          <div className="liquid-skeleton h-8 w-72 max-w-full rounded-xl sm:h-10 sm:w-80" />
          <div className="liquid-skeleton h-4 w-full max-w-md rounded-lg" />
        </div>

        <div className="liquid-card space-y-3.5 p-4 sm:space-y-4 sm:p-6">
          <div className="flex flex-col gap-2.5 md:flex-row md:gap-3">
            <div className="liquid-skeleton h-11 flex-1 rounded-xl" />
            <div className="flex gap-2">
              <div className="liquid-skeleton h-11 flex-1 rounded-full md:w-32 md:flex-none" />
              <div className="liquid-skeleton h-11 w-24 rounded-full" />
            </div>
          </div>
          <div className="hidden grid-cols-2 gap-3 border-t border-[var(--glass-stroke)] pt-4 md:grid md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="liquid-skeleton h-10 rounded-xl" />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="liquid-card space-y-3 p-4 sm:space-y-4 sm:p-6">
              <div className="flex justify-between">
                <div className="liquid-skeleton h-4 w-20 rounded-full" />
                <div className="liquid-skeleton h-4 w-24 rounded-full" />
              </div>
              <div className="liquid-skeleton h-5 w-5/6 rounded-lg" />
              <div className="liquid-skeleton h-9 w-full rounded-lg" />
              <div className="liquid-skeleton h-7 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
