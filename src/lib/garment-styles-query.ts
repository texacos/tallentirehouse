import { queryOptions, useQuery } from "@tanstack/react-query";
import { fetchGarmentStyles } from "./garment-styles.functions";

export const garmentStylesQueryOptions = queryOptions({
  queryKey: ["garment-styles"],
  queryFn: () => fetchGarmentStyles(),
  staleTime: 60_000,
});

export function useGarmentStyles() {
  return useQuery(garmentStylesQueryOptions).data ?? [];
}
