import {
  View,
  ScrollView,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Animated,
  TextInput,
  Keyboard,
  StatusBar,
  StyleSheet,
  Image,
  FlatList,
} from "react-native";
import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors, useThemeColors } from "@/src/constants/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import StartNewTripCard from "@/src/components/trips/StartNewTripCard";
import UserTripList from "@/src/components/trips/UserTripList";

import GlobalLocationHeader from "@/src/components/common/GlobalLocationHeader";
import { useUser } from "@/src/context/UserContext";
import { useTrips, useDeleteTrip, useRecommendedTrips, tripQueryKeys } from "@/src/hooks/queries/useTrips";
import { UserTrip } from "@/src/constants";
import TripCardSkeleton from "@/src/components/skeleton/TripCardSkeleton";
import { useTheme } from "@/src/context/ThemeContext";
import { useQueryClient } from "@tanstack/react-query";
import { apiPost } from "@/src/lib/api";
import SafarAlert from "@/src/components/ui/SafarAlert";

const { width, height } = Dimensions.get("window");

export default function Mytrip() {
  const insets = useSafeAreaInsets();
  const { userProfile, loading: authLoading } = useUser();
  const { theme, toggleTheme, isDark } = useTheme();
  const colors = useThemeColors();
  const deleteTrip = useDeleteTrip();
  const { data: userTrips = [], isLoading: tripsLoading, refetch } = useTrips();
  const { data: recommendedTrips = [], refetch: refetchRecommended } = useRecommendedTrips();
  const queryClient = useQueryClient();
  
  const loading = authLoading || tripsLoading;

  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isManualRefresh, setIsManualRefresh] = useState(false);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [selectedRecTrip, setSelectedRecTrip] = useState<any>(null);
  const firstName = userProfile?.fullName?.trim()?.split(" ")[0] || "Explorer";

  const handleDelete = (deletedId: string) => {
    deleteTrip.mutate(deletedId);
  };

  const handleCloneRecommended = async (item: any) => {
    try {
      setCloningId(item.id);
      await apiPost("/api/v1/trips", {
        trip_plan: item.trip_plan,
        image_urls: item.image_urls,
        total_days: item.total_days,
        traveler: { id: 1, title: "Solo", desc: "A solo traveler", people: "1" },
        traveler_mode: item.traveler_mode || "SOLO",
        concert_data: null
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: tripQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ["trips", "recommended"] })
      ]);
    } catch (e) {
      console.error(e);
    } finally {
      setCloningId(null);
      setSelectedRecTrip(null);
    }
  };

  const handleManualRefresh = async () => {
    setIsManualRefresh(true);
    await Promise.all([refetch(), refetchRecommended()]);
    setIsManualRefresh(false);
  };

  useEffect(() => {
    const requestLocationUpfront = async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === "undetermined") {
          await Location.requestForegroundPermissionsAsync();
        }
      } catch (e) {
      }
    };
    requestLocationUpfront();
  }, []);

  const filteredTrips = useMemo(() => {
    if (!searchQuery.trim()) return userTrips;
    const q = searchQuery.toLowerCase().trim();
    return userTrips.filter((item: UserTrip) => {
      const tripName = item?.concertData?.artist
        ? `${item.concertData.artist} Concert`
        : item?.tripPlan?.tripName || "My Trip";

      const tripLocation = (item as any)?.tripData?.locationInfo?.name || "";
      const discoverLocation = (item as any)?.discoverData?.locationInfo?.name || "";

      return (
        tripName.toLowerCase().includes(q) ||
        tripLocation.toLowerCase().includes(q) ||
        discoverLocation.toLowerCase().includes(q)
      );
    });
  }, [userTrips, searchQuery]);

  const toggleSearch = () => {
    if (isSearching) {
      setSearchQuery("");
      Keyboard.dismiss();
    }
    setIsSearching(!isSearching);
  };

  const currentHour = new Date().getHours();
  const timeGreeting =
    currentHour < 12
      ? "GOOD MORNING"
      : currentHour < 17
        ? "GOOD AFTERNOON"
        : "GOOD EVENING";

  const header = useMemo(() => (
    <View style={{ paddingTop: insets.top }}>
      <View style={styles.header}>
        {isSearching ? (
          <View style={[styles.searchBarWrapper, { backgroundColor: colors.SURFACE, borderColor: colors.BORDER }]}>
            <Ionicons
              name="search"
              size={20}
              color={colors.GRAY}
              style={styles.searchIcon}
            />
            <TextInput
              style={[styles.searchInput, { color: colors.TEXT }]}
              placeholder="Search journeys..."
              placeholderTextColor={colors.GRAY}
              autoFocus={true}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <TouchableOpacity onPress={toggleSearch} style={styles.closeBtn}>
              <Ionicons name="close-circle" size={22} color={colors.GRAY} />
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.greetingWrapper}>
              <Text style={[styles.welcomeText, { color: colors.MUTED_TEXT }]}>{timeGreeting}</Text>
              <View style={styles.nameRow}>
                <Text
                  style={[styles.title, { color: colors.TEXT }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {firstName}
                </Text>
                <View style={[styles.goldDot, { backgroundColor: colors.SECONDARY }]} />
              </View>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={[styles.iconButton, { backgroundColor: colors.SURFACE, borderColor: colors.BORDER }]}
                activeOpacity={0.8}
                onPress={toggleTheme}
              >
                <Ionicons
                  name={isDark ? "sunny-outline" : "moon-outline"}
                  size={22}
                  color={colors.TEXT}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.iconButton, { backgroundColor: colors.SURFACE, borderColor: colors.BORDER }]}
                activeOpacity={0.8}
                onPress={toggleSearch}
              >
                <Ionicons
                  name="search-outline"
                  size={22}
                  color={colors.TEXT}
                />
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      {loading ? (
        <View style={{ flex: 1 }}>
          <TripCardSkeleton />
          <TripCardSkeleton />
          <TripCardSkeleton />
        </View>
      ) : null}
    </View>
  ), [isSearching, searchQuery, colors, isDark, firstName, timeGreeting, loading, toggleTheme, toggleSearch, insets.top]);

  const renderEmpty = () => {
    if (loading) return null;

    if (searchQuery.trim()) {
      return (
        <View style={styles.noResults}>
          <View style={[styles.noResultsIcon, { backgroundColor: colors.SURFACE }]}>
            <Ionicons
              name="search-outline"
              size={42}
              color={colors.TEXT}
              style={{ opacity: 0.2 }}
            />
          </View>
          <Text style={[styles.noResultsText, { color: colors.TEXT }]}>NO JOURNEYS FOUND</Text>
          <Text style={[styles.noResultsSubtext, { color: colors.MUTED_TEXT }]}>
            We couldn't find any trips matching "{searchQuery}".
          </Text>
        </View>
      );
    }
    return <StartNewTripCard />;
  };

  const footer = useMemo(() => {
    if (recommendedTrips.length === 0) return null;
    return (
      <View style={{ marginTop: 30, paddingBottom: 50 }}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.TEXT }]}>Recommended Trips</Text>
          <View style={[styles.goldDot, { backgroundColor: colors.SECONDARY }]} />
        </View>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={recommendedTrips}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingVertical: 10 }}
          renderItem={({ item }) => {
            const plan = item.trip_plan || {};
            const tripName = plan.tripName || plan.trip_name || ("Trip to " + item.normalized_key);
            const img = item.image_urls?.[0] || "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=300&q=80";
            return (
              <TouchableOpacity
                onPress={() => setSelectedRecTrip(item)}
                style={[styles.recCard, { backgroundColor: colors.SURFACE, borderColor: colors.BORDER }]}
              >
                <Image
                  source={{ uri: img }}
                  style={styles.recImage}
                />
                <View style={styles.recContent}>
                  <Text style={[styles.recTitle, { color: colors.TEXT }]} numberOfLines={1}>
                    {tripName}
                  </Text>
                  <Text style={[styles.recSubtitle, { color: colors.MUTED_TEXT }]}>
                    {item.total_days} Days • {item.trip_category || "General"}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      </View>
    );
  }, [recommendedTrips, colors]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.BACKGROUND }}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <UserTripList
        userTrips={loading ? [] : filteredTrips}
        onDelete={handleDelete}
        isPaused={isSearching}
        ListHeaderComponent={header}
        ListEmptyComponent={renderEmpty()}
        ListFooterComponent={footer}
        contentContainerStyle={{ backgroundColor: colors.BACKGROUND }}
        refreshing={isManualRefresh}
        onRefresh={handleManualRefresh}
      />
      <SafarAlert
        visible={!!selectedRecTrip}
        title="Clone Recommended Journey"
        message={`Would you like to import "${selectedRecTrip?.trip_plan?.tripName || 'this journey'}" to your collection as a new trip?`}
        type="confirm"
        confirmText="Clone"
        cancelText="Cancel"
        loading={cloningId !== null}
        onConfirm={() => handleCloneRecommended(selectedRecTrip)}
        onCancel={() => setSelectedRecTrip(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: width * 0.03,
    paddingBottom: 160,
    flexGrow: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    minHeight: 60,
    marginBottom: 10,
  },
  greetingWrapper: {
    flex: 1,
    justifyContent: "flex-end",
    marginRight: 15,
  },
  welcomeText: {
    fontFamily: "outfitMedium",
    fontSize: 11,
    letterSpacing: 3,
    marginBottom: 0,
    textTransform: "uppercase",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: -4,
  },
  title: {
    fontFamily: "playfairBold",
    fontSize: 28,
  },
  goldDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginLeft: 2,
    marginBottom: 8,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 6,
  },
  iconButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.SURFACE,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.05)",
    shadowColor: Colors.BLACK,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  searchBarWrapper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.SURFACE,
    borderRadius: 16,
    paddingHorizontal: 12,
    height: 52,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    shadowColor: Colors.BLACK,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  searchIcon: { marginRight: 8 },
  searchInput: {
    flex: 1,
    fontFamily: "outfit",
    fontSize: 16,
    color: Colors.TEXT,
  },
  closeBtn: { padding: 4 },
  banner: {
    flexDirection: "row",
    padding: 8,
    borderRadius: 6,
    marginTop: 10,
    justifyContent: "center",
  },
  bannerText: { color: "white", fontFamily: "outfit" },
  noResults: {
    alignItems: "center",
    marginTop: height * 0.08,
    paddingHorizontal: width * 0.1,
  },
  noResultsIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(0,0,0,0.03)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  noResultsText: {
    fontFamily: "playfairBold",
    fontSize: 22,
    color: Colors.TEXT,
    textAlign: "center",
    letterSpacing: 1,
  },
  noResultsSubtext: {
    fontFamily: "outfit",
    fontSize: 15,
    color: Colors.MUTED_TEXT,
    textAlign: "center",
    lineHeight: 22,
    marginTop: 8,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    marginBottom: 15,
  },
  sectionTitle: {
    fontFamily: "playfairBold",
    fontSize: 22,
  },
  recCard: {
    width: 220,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    marginRight: 15,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  recImage: {
    width: "100%",
    height: 120,
  },
  recContent: {
    padding: 12,
  },
  recTitle: {
    fontFamily: "outfitBold",
    fontSize: 15,
    marginBottom: 4,
  },
  recSubtitle: {
    fontFamily: "outfit",
    fontSize: 12,
  },
});
