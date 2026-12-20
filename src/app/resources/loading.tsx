export default function ResourcesLoadingSkeleton() {
  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-14 lg:py-20">
      <div className="mx-auto max-w-[1380px] space-y-8 px-5 sm:px-8 lg:px-12">
        <div className="space-y-3 border-b border-[var(--glass-stroke)] pb-8">
          <div className="liquid-skeleton h-6 w-44 rounded-full" />
          <div className="liquid-skeleton h-10 w-80 max-w-full rounded-xl" />
          <div className="liquid-skeleton h-4 w-[32rem] max-w-full rounded-lg" />
        </div>

        <div className="liquid-card space-y-4 p-6">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="liquid-skeleton h-11 flex-1 rounded-xl" />
            <div className="liquid-skeleton h-11 w-36 rounded-full" />
            <div className="liquid-skeleton h-11 w-24 rounded-full" />
          </div>
          <div className="grid grid-cols-1 gap-3 border-t border-[var(--glass-stroke)] pt-4 sm:grid-cols-2 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="liquid-skeleton h-10 rounded-xl" />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="liquid-card space-y-4 p-6">
              <div className="flex justify-between">
                <div className="liquid-skeleton h-5 w-20 rounded-full" />
                <div className="liquid-skeleton h-5 w-24 rounded-full" />
              </div>
              <div className="liquid-skeleton h-6 w-5/6 rounded-lg" />
              <div className="liquid-skeleton h-10 w-full rounded-lg" />
              <div className="liquid-skeleton h-8 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
