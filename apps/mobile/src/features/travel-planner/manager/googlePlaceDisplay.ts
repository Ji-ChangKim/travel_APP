import { useQueries } from '@tanstack/react-query';
import { requestFoundation } from '@wherego/api-client';
import type { WorkspaceSchedule } from '@wherego/domain';
import { z } from 'zod';
import { serverOptions } from '@/features/workspace/shared/manager/service';
import { useLocale } from '@/features/localization/localeState';
import { useTripStore } from '@/stores/useTripStore';
import { plannerGooglePlaceSchema } from '../model/googlePlace';

export async function searchGoogleDisplay(
  owner: string,
  query: string,
  language: string,
  signal?: AbortSignal,
) {
  const options = await serverOptions(owner);
  if (signal?.aborted) throw new Error('SEARCH_CANCELLED');
  const response = await requestFoundation(
    options,
    `/places/search?q=${encodeURIComponent(query)}&language=${language}`,
    { signal },
  );
  return z.array(plannerGooglePlaceSchema).max(10).parse(response.data);
}

export function useGooglePlaceDisplay(visits: WorkspaceSchedule[]) {
  const language = useLocale();
  const user = useTripStore((state) => state.currentUser);
  const ids = [
    ...new Set(
      visits.flatMap((visit) =>
        visit.googlePlaceId ? [visit.googlePlaceId] : [],
      ),
    ),
  ];
  const queries = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['planner-google-display', user?.id, language, id],
      enabled: Boolean(user && user.authProvider !== 'guest'),
      retry: false,
      staleTime: 0,
      gcTime: 0,
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const options = await serverOptions(user!.id);
        const response = await requestFoundation(
          options,
          `/places/${encodeURIComponent(id)}?language=${language}`,
          { signal },
        );
        return plannerGooglePlaceSchema.parse(response.data);
      },
    })),
  });
  const data = new Map(ids.map((id, index) => [id, queries[index]?.data]));
  return {
    // 이 반환값은 표시 전용이며 session.draft·pending·DB에 전달하지 않는다.
    visits: visits.map((visit) => {
      const place = visit.googlePlaceId && data.get(visit.googlePlaceId);
      return place
        ? {
            ...visit,
            title: place.title,
            address: place.address,
            location: place.location,
          }
        : visit;
    }),
    places: [...data.values()].filter((place) => Boolean(place)),
    failed: queries.some((query) => query.isError),
    loading: queries.some((query) => query.isLoading),
  };
}
