export default function TeamsLoading() {
  return (
    <div className="mx-auto max-w-[1380px] space-y-5 px-4 py-6 sm:space-y-6 sm:px-8 sm:py-10 lg:px-12">
      <div className="liquid-panel space-y-3 p-4 sm:space-y-4 sm:p-8">
        <div className="liquid-skeleton h-5 w-36 rounded-full" />
        <div className="liquid-skeleton h-8 w-56 max-w-full rounded-2xl sm:h-10 sm:w-80" />
        <div className="flex gap-2 pt-1">
          <div className="liquid-skeleton h-11 flex-1 rounded-full sm:w-32 sm:flex-none" />
          <div className="liquid-skeleton h-11 flex-1 rounded-full sm:w-32 sm:flex-none" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="liquid-card space-y-3 overflow-hidden p-4 sm:p-5">
            <div className="liquid-skeleton aspect-[16/9] w-full rounded-2xl" />
            <div className="liquid-skeleton h-5 w-3/4 rounded-full" />
            <div className="liquid-skeleton h-4 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
