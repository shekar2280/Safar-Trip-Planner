import { useState, useMemo, useEffect } from "react";
import { Linking, Alert } from "react-native";
import { useActiveTrip } from "@/src/context/ActiveTripContext";
import { auth } from "@/src/lib/firebase";
import { fallbackImages } from "@/src/constants";
import { PlaceItem, SightItem, ExperienceItem, JourneyItem, VisibilityState, LocalExperience } from "@/src/constants";
import { useLocationTracker } from "@/src/hooks/useLocationTracker";
import { getDistance } from "@/src/utils/geoUtils";
import { apiGet, apiPost } from "@/src/lib/api";

let Speech: any;
try {
  Speech = require("expo-speech");
} catch (e) {
  Speech = null;
}

export const useDayPlanner = () => {
  const user = auth.currentUser;
  const { activeTrip, toggleVisited, toggleSkipped, finalizeTrip } = useActiveTrip();

  const {
    userLocation,
    showLocationAlert,
    isLocationBlocked,
    loading,
    refreshLocation,
    setShowLocationAlert,
  } = useLocationTracker();

  const [processingIndex, setProcessingIndex] = useState<number | null>(null);
  const [concluding, setConcluding] = useState(false);
  const [showConcludeAlert, setShowConcludeAlert] = useState(false);
  const isFinished = activeTrip?.isFinished || false;

  const [resolvedCoords, setResolvedCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [coordinateSource, setCoordinateSource] = useState<string>("searching");

  const effectiveLocation = useMemo(() => {
    if (userLocation) return userLocation;
    return resolvedCoords;
  }, [userLocation, resolvedCoords]);

  const currentSource = useMemo(() => {
    if (userLocation) return "live";
    return coordinateSource;
  }, [userLocation, coordinateSource]);

  const randomFallback = useMemo(() => {
    return fallbackImages[Math.floor(Math.random() * fallbackImages.length)];
  }, [activeTrip?.id]);

  const displayImage = useMemo(() => {
    const tripData = activeTrip as any;
    const personalImages = tripData?.concertData?.image_urls || tripData?.concertData?.imageUrl;
    if (Array.isArray(personalImages) && personalImages.length > 0) {
      return { uri: personalImages[0] };
    } else if (typeof personalImages === "string" && personalImages.trim().length > 0) {
      return { uri: personalImages };
    }

    const img = activeTrip?.imageUrl;
    if (Array.isArray(img) && img.length > 0) {
      return { uri: img[2] || img[0] };
    }
    if (typeof img === "string" && img.trim().length > 0) {
      return { uri: img };
    }
    return randomFallback;
  }, [activeTrip?.imageUrl, (activeTrip as any)?.concertData, randomFallback]);

  const sections = useMemo(() => {
    if (!activeTrip?.tripPlan) return { active: [] as JourneyItem[], completed: [] as JourneyItem[] };

    const { dailyItinerary, recommendations } = activeTrip.tripPlan;
    const completedIndices = activeTrip.visitedIndices || [];
    const skippedIndices = activeTrip.skipped_indices || [];

    const rawArray: any[] = Array.isArray(dailyItinerary)
      ? dailyItinerary
      : (dailyItinerary as any)?.places || [];

    const itineraryArray: PlaceItem[] = (rawArray.length > 0 && rawArray[0].places)
      ? rawArray.flatMap((day: any) => day.places || [])
      : rawArray;

    const allSights: SightItem[] = itineraryArray.map((p, idx) => ({
      ...p,
      isLocation: true,
      originalIndex: idx,
      isDone: completedIndices.includes(idx),
      isSkipped: skippedIndices.includes(idx),
      distance: (effectiveLocation && p.geoCoordinates)
        ? getDistance(
          effectiveLocation.latitude,
          effectiveLocation.longitude,
          p.geoCoordinates.latitude,
          p.geoCoordinates.longitude,
        )
        : null,
    }));

    const allExps: ExperienceItem[] = (recommendations?.localExperiences || []).map((e: LocalExperience, idx: number) => ({
      ...e,
      placeName: e.experienceName,
      isDone: false,
      isLocation: false,
    }));

    const sortedSights = [...allSights].sort(
      (a, b) => (a.distance ?? 999) - (b.distance ?? 999),
    );

    const mappedJourney: JourneyItem[] = sortedSights.map((sight, index) => ({
      ...sight,
      activity: allExps[index] || null,
    }));

    const completed = mappedJourney.filter((item) => item.isDone);
    
    let active: JourneyItem[];
    if (isFinished) {
      active = [];
    } else {
      const unvisited = mappedJourney.filter((item) => !item.isDone);
      const normal = unvisited.filter(item => !(item as any).isSkipped);
      const postponed = unvisited.filter(item => (item as any).isSkipped);
      active = [...normal, ...postponed];
    }

    return { active, completed };
  }, [effectiveLocation, activeTrip?.visitedIndices, activeTrip?.skipped_indices, activeTrip?.tripPlan, isFinished]);

  const visibilityMap = useMemo((): VisibilityState[] => {
    return sections.active.map((_, idx) => {
      if (idx === 0) return 'full';
      if (idx === 1) return 'teaser';
      return 'locked';
    });
  }, [sections.active]);

  const lockedCount = useMemo(
    () => sections.active.filter((_, idx) => visibilityMap[idx] === 'locked').length,
    [sections.active, visibilityMap]
  );

  const openNavigation = (placeName: string) => {
    const query = encodeURIComponent(`${placeName} ${activeTrip?.tripPlan?.tripName}`);
    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    Linking.openURL(url);
  };

  const findNearbyFood = (placeName: string) => {
    const searchQuery = encodeURIComponent(`Best Restaurants near ${placeName} ${activeTrip?.tripPlan?.tripName || ""}`);
    const url = `https://www.google.com/maps/search/?api=1&query=${searchQuery}`;
    Linking.openURL(url);
  };

  const handleMarkAsDone = async (item: JourneyItem) => {
    if (user && activeTrip) {
      const idx = item.originalIndex;
      setProcessingIndex(idx);
      await toggleVisited(activeTrip.id, idx);
      refreshLocation(true);
      setProcessingIndex(null);
    }
  };

  const handleSkipPlace = async (item: JourneyItem) => {
    if (user && activeTrip) {
      const idx = item.originalIndex;
      setProcessingIndex(idx);
      await toggleSkipped(activeTrip.id, idx);
      refreshLocation(true);
      setProcessingIndex(null);
    }
  };

  const handleConfirmConclude = async () => {
    setShowConcludeAlert(false);
    if (!activeTrip) return;
    setConcluding(true);
    await finalizeTrip(activeTrip.id);
    setConcluding(false);
  };

  const [rawDetours, setRawDetours] = useState<any[]>([]);
  const [remainingBudget, setRemainingBudget] = useState<number | null>(null);
  const [detoursLoading, setDetoursLoading] = useState(false);
  const [playingNarrationXid, setPlayingNarrationXid] = useState<string | null>(null);
  const [detourQuery, setDetourQuery] = useState("");

  const fetchDetours = async () => {
    if (!activeTrip) return;
    try {
      setDetoursLoading(true);
      let url = `/api/v1/trips/${activeTrip.id}/detours`;
      
      const params: string[] = [];
      if (userLocation?.latitude && userLocation?.longitude) {
        params.push(`lat=${userLocation.latitude}`);
        params.push(`lon=${userLocation.longitude}`);
      }
      
      if (params.length > 0) {
        url += `?${params.join("&")}`;
      }
      
      const res = await apiGet<any>(url);
      if (res) {
        setRawDetours(res.detours || []);
        setRemainingBudget(res.remaining_budget);
        
        if (res.resolved_lat && res.resolved_lon) {
          setResolvedCoords({
            latitude: res.resolved_lat,
            longitude: res.resolved_lon
          });
        }
        if (res.coordinate_source) {
          setCoordinateSource(res.coordinate_source);
        }
      }
    } catch (e) {
      console.error("Error fetching detours:", e);
    } finally {
      setDetoursLoading(false);
    }
  };

  useEffect(() => {
    fetchDetours();
  }, [activeTrip?.id, userLocation]);

  const detours = useMemo(() => {
    const query = detourQuery.trim().toLowerCase();
    if (!query) return rawDetours;

    const distanceMatch = query.match(/(\d+)\s*(?:km|kilometers|kilometer)/);
    const maxDistance = distanceMatch ? parseFloat(distanceMatch[1]) : null;

    const cleanQuery = query
      .replace(/\d+\s*(?:km|kilometers|kilometer)/g, "")
      .replace(/within|near|under|less than|places|place/g, "")
      .trim();

    const keywords = cleanQuery ? cleanQuery.split(/\s+/) : [];

    return rawDetours.filter(d => {
      if (maxDistance !== null && d.distance_km !== null && d.distance_km > maxDistance) {
        return false;
      }
      if (keywords.length > 0) {
        return keywords.every(kw => 
          (d.name || "").toLowerCase().includes(kw) || 
          (d.kinds || "").toLowerCase().includes(kw)
        );
      }
      return true;
    });
  }, [rawDetours, detourQuery]);

  const handleVote = async (placeXid: string, voteValue: number) => {
    if (!activeTrip) return;
    try {
      setRawDetours(prev => prev.map(d => {
        if (d.xid === placeXid) {
          const currentVote = d.my_vote || 0;
          let upDiff = 0;
          let downDiff = 0;
          
          if (currentVote === 1) upDiff = -1;
          if (currentVote === -1) downDiff = -1;
          
          if (voteValue === 1) upDiff += 1;
          if (voteValue === -1) downDiff += 1;

          return {
            ...d,
            my_vote: voteValue === currentVote ? 0 : voteValue,
            upvotes: Math.max(0, d.upvotes + upDiff),
            downvotes: Math.max(0, d.downvotes + downDiff)
          };
        }
        return d;
      }));

      await apiPost(`/api/v1/trips/${activeTrip.id}/votes`, {
        place_xid: placeXid,
        vote: voteValue
      });
      fetchDetours();
    } catch (e) {
      console.error("Error voting:", e);
    }
  };

  const handleSpeakGuide = async (placeName: string, xid: string) => {
    if (playingNarrationXid === xid) {
      if (Speech) {
        Speech.stop();
      }
      setPlayingNarrationXid(null);
      return;
    }

    try {
      setPlayingNarrationXid(xid);
      const res = await apiGet<{ transcript: string }>(`/api/v1/discovery/voice-guide?placeName=${encodeURIComponent(placeName)}`);
      if (res && res.transcript) {
        if (Speech) {
          Speech.speak(res.transcript, {
            onDone: () => setPlayingNarrationXid(null),
            onError: () => setPlayingNarrationXid(null)
          });
        } else {
          Alert.alert("Local Audio Guide", res.transcript);
          setPlayingNarrationXid(null);
        }
      }
    } catch (e) {
      console.error("Error speaking narration:", e);
      setPlayingNarrationXid(null);
    }
  };

  return {
    activeTrip,
    isFinished,
    loading,
    effectiveLocation,
    displayImage,
    sections,
    visibilityMap,
    lockedCount,
    processingIndex,
    concluding,
    showConcludeAlert,
    setShowConcludeAlert,
    showLocationAlert,
    setShowLocationAlert,
    isLocationBlocked,
    refreshLocation,
    openNavigation,
    findNearbyFood,
    handleMarkAsDone,
    handleSkipPlace,
    handleConfirmConclude,
    detours,
    remainingBudget,
    detoursLoading,
    playingNarrationXid,
    handleVote,
    handleSpeakGuide,
    detourQuery,
    setDetourQuery,
    currentSource,
    fetchDetours,
  };
};
