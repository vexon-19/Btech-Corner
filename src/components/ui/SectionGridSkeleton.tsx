export function SectionGridSkeleton({
  cards = 6,
  withFilterBar = true,
}: {
  cards?: number;
  withFilterBar?: boolean;
}) {
  return (
    <section
      aria-busy="true"
      aria-label="Loading page content"
      className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-14 lg:py-20"
    >
      <div className="mx-auto max-w-[1380px] space-y-8 px-5 sm:px-8 lg:px-12">
        <div className="space-y-3 border-b border-[var(--glass-stroke)] pb-8">
          <div className="liquid-skeleton h-6 w-40 rounded-full" />
          <div className="liquid-skeleton h-10 w-80 max-w-full rounded-xl" />
          <div className="liquid-skeleton h-4 w-[30rem] max-w-full rounded-lg" />
        </div>

        {withFilterBar && (
          <div className="liquid-card flex flex-col gap-3 p-5 sm:flex-row">
            <div className="liquid-skeleton h-10 flex-1 rounded-xl" />
            <div className="liquid-skeleton h-10 w-36 rounded-full" />
            <div className="liquid-skeleton h-10 w-28 rounded-full" />
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: cards }).map((_, idx) => (
            <div key={idx} className="liquid-card space-y-4 p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="liquid-skeleton h-5 w-20 rounded-full" />
                <div className="liquid-skeleton h-5 w-24 rounded-full" />
              </div>
              <div className="liquid-skeleton h-6 w-5/6 rounded-lg" />
              <div className="liquid-skeleton h-12 w-full rounded-lg" />
              <div className="liquid-skeleton h-9 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
