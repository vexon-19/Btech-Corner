import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { getRelatedResources, getResourceDetailById } from '@/lib/resources';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { ResourceDetailView } from '@/features/resources/ResourceDetailView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();

  if (!ctx) {
    return {
      title: 'Sign In to View Resource',
      description: 'Sign in to access engineering study materials on BTech Corner Study Hub.',
      robots: { index: false, follow: false },
    };
  }

  const detail = await getResourceDetailById(id, ctx);

  if (!detail) {
    return {
      title: 'Resource Not Found',
      robots: { index: false, follow: false },
    };
  }

  return {
    title: detail.resource.title,
    description: detail.resource.description,
    robots: { index: false, follow: false },
  };
}

export default async function ResourceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();

  if (!ctx) {
    return (
      <ContextualGuestAccess
        variant="resources"
        nextPath={`/resources/${encodeURIComponent(id)}`}
      />
    );
  }

  const detail = await getResourceDetailById(id, ctx);

  if (!detail) {
    notFound();
  }

  const relatedResources = await getRelatedResources(detail.resource, ctx, 4);
  const viewerWatermark = `${ctx.profile.fullName} · ${ctx.userId.slice(0, 8).toUpperCase()}`;

  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-12 lg:py-16">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-75" />
        <div className="absolute bottom-0 right-1/4 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-70" />
      </div>
      <div className="relative mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <ResourceDetailView
          detail={detail}
          relatedResources={relatedResources}
          viewerWatermark={viewerWatermark}
        />
      </div>
    </section>
  );
}
