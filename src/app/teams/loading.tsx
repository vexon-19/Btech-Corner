export default function TeamsLoading() {
  return (
    <div className="mx-auto max-w-[1380px] space-y-6 px-5 py-10 sm:px-8 lg:px-12">
      <div className="liquid-panel p-8 space-y-4">
        <div className="liquid-skeleton h-5 w-44 rounded-full" />
        <div className="liquid-skeleton h-10 w-80 max-w-full rounded-2xl" />
        <div className="liquid-skeleton h-4 w-2/3 rounded-full" />
        <div className="flex gap-2 pt-2">
          <div className="liquid-skeleton h-10 w-32 rounded-full" />
          <div className="liquid-skeleton h-10 w-32 rounded-full" />
          <div className="liquid-skeleton h-10 w-36 rounded-full" />
          <div className="liquid-skeleton h-10 w-32 rounded-full" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="liquid-card overflow-hidden p-5 space-y-3">
            <div className="liquid-skeleton aspect-[16/9] w-full rounded-2xl" />
            <div className="liquid-skeleton h-5 w-3/4 rounded-full" />
            <div className="liquid-skeleton h-4 w-full rounded-full" />
            <div className="liquid-skeleton h-4 w-2/3 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
