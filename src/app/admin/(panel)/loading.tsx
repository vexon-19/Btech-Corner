export default function AdminLoadingSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading admin workspace">
      <div className="liquid-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:p-8">
        <div className="space-y-2.5">
          <div className="liquid-skeleton h-4 w-36 rounded-full" />
          <div className="liquid-skeleton h-9 w-64 max-w-full rounded-xl" />
          <div className="liquid-skeleton h-4 w-96 max-w-full rounded-lg" />
        </div>
        <div className="liquid-skeleton h-10 w-64 max-w-full rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="liquid-card space-y-3 p-5">
            <div className="flex items-center justify-between">
              <div className="liquid-skeleton h-3.5 w-24 rounded-full" />
              <div className="liquid-skeleton h-8 w-8 rounded-xl" />
            </div>
            <div className="liquid-skeleton h-8 w-20 rounded-lg" />
            <div className="liquid-skeleton h-3 w-3/4 rounded-md" />
          </div>
        ))}
      </div>

      <div className="liquid-card space-y-4 p-6">
        <div className="liquid-skeleton h-6 w-52 rounded-lg" />
        <div className="liquid-skeleton h-52 w-full rounded-2xl" />
      </div>
    </div>
  );
}
