import { QueryClient, onlineManager } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { storage } from "../utils/storage";
import NetInfo from "@react-native-community/netinfo";
import { ApiError } from "./api";
onlineManager.setEventListener((setOnline) => {
  return NetInfo.addEventListener((state) => {
    setOnline(!!state.isConnected);
  });
});

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiError) {
          if (error.status === 429 || error.status === 401 || error.status === 403) {
            return false;
          }
        }
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
      staleTime: 60 * 60 * 1000,
      gcTime: 7 * 24 * 60 * 60 * 1000,
      networkMode: "offlineFirst",
    },
    mutations: {
      networkMode: "offlineFirst",
      retry: (failureCount, error) => {
        if (error instanceof ApiError) {
          if (error.status === 429 || error.status === 401 || error.status === 403) {
            return false;
          }
        }
        return failureCount < 3;
      },
      retryDelay: (attempt) => {
        return Math.min(attempt > 1 ? 2 ** attempt * 1000 : 1000, 30 * 1000);
      },
    },
  },
});

export const asyncStoragePersister = createAsyncStoragePersister({
  storage: {
    getItem: (key) => {
      const value = storage.getString(key);
      return value === undefined ? null : value;
    },
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => {
      storage.remove(key);
    },
  },
  key: "SAFAR_QUERY_CACHE",
  throttleTime: 1000,
  serialize: (client) => {
    try {
      const cloned = JSON.parse(JSON.stringify(client));
      if (cloned && Array.isArray(cloned.queries)) {
        cloned.queries = cloned.queries.filter(
          (q: any) => q.queryKey && q.queryKey[0] !== "trendingPlaces"
        );

        cloned.queries.forEach((q: any) => {
          if (
            q.queryKey &&
            q.queryKey[0] === "trips" &&
            q.queryKey[1] === "list"
          ) {
            if (Array.isArray(q.state?.data)) {
              q.state.data = q.state.data.map((trip: any) => {
                if (!trip.isActive) {
                  const { tripPlan, ...rest } = trip;
                  return rest;
                }
                return trip;
              });
            }
          }
        });
      }
      return JSON.stringify(cloned);
    } catch {
      return JSON.stringify(client);
    }
  },
});
