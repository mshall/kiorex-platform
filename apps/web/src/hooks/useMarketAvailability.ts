import { useMarkets } from "@/api/services";
import { useMarket } from "@/components/MarketSelector";

/** Is the chosen market open for booking? `live` is undefined while the list is unknown (never guessed as open or closed); `pending` is true only while the list is still loading
 *  (a failed list is not pending: the search then runs and the server's own decision, carried in its answer, applies). The global strip and the search page both read this. */
export function useMarketLive(): { live: boolean | undefined; pending: boolean } {
  const market = useMarket();
  const { data, isLoading } = useMarkets();
  return { live: data ? !!data.find((x) => x.code === market)?.live : undefined, pending: isLoading };
}
