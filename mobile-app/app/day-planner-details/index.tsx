import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Linking,
  Dimensions,
  StatusBar,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Modal,
} from "react-native";
import { BlurView } from "expo-blur";
import { MotiView } from "moti";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/src/constants/theme";
import { useTheme } from "@/src/context/ThemeContext";
import { Image } from "expo-image";
import SafarAlert from "@/src/components/ui/SafarAlert";
import { LocationStatus } from "@/src/components/planner/LocationStatus";
import { PlannerItem } from "@/src/components/planner/PlannerItem";
import { LockedSight } from "@/src/components/planner/LockedSight";
import { useDayPlanner } from "@/src/hooks/useDayPlanner";

const { height } = Dimensions.get("window");

export default function DailyPlanner() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { isDark } = useTheme();

  const {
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
  } = useDayPlanner();

  const [isListening, setIsListening] = React.useState(false);
  const [voiceText, setVoiceText] = React.useState("");
  const voiceInputRef = React.useRef<any>(null);

  const handleStartVoiceListening = () => {
    setVoiceText("");
    setIsListening(true);
    setTimeout(() => {
      voiceInputRef.current?.focus();
    }, 150);
  };

  const handleFinishListening = () => {
    setIsListening(false);
    setDetourQuery(voiceText);
  };

  const isCommercialQuery = React.useMemo(() => {
    const query = detourQuery.trim().toLowerCase();
    if (!query) return false;
    const commercialKeywords = [
      "pizza", "food", "restaurant", "cafe", "coffee", "atm", "hotel", 
      "burger", "mall", "market", "shop", "bar", "pub", "club", 
      "dine", "eat", "drink", "mcdonald", "starbucks", "kfc", "diner"
    ];
    return commercialKeywords.some(kw => query.includes(kw));
  }, [detourQuery]);

  const handleOpenGoogleMapsForQuery = () => {
    const query = encodeURIComponent(`${detourQuery} near ${effectiveLocation?.latitude || ""},${effectiveLocation?.longitude || ""}`);
    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    Linking.openURL(url);
  };

  if (loading) {
    return (
      <View
        style={[
          styles.container,
          styles.loadingContainer,
          { backgroundColor: colors.BACKGROUND, paddingTop: insets.top },
        ]}
      >
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
        <View style={styles.loadingContent}>
          <ActivityIndicator size="large" color="#D4AF37" />
          <Text style={[styles.loadingTitle, { color: colors.TEXT }]}>Curating Your Journey</Text>
          <Text style={[styles.loadingSubtitle, { color: colors.MUTED_TEXT }]}>
            Handpicking the best sights for this moment...
          </Text>
          {[1, 2, 3].map((i) => (
            <View key={i} style={[styles.skeletonRow, { opacity: 1 - i * 0.25 }]}>
              <View style={[styles.skeletonDot, { backgroundColor: colors.BORDER }]} />
              <View style={styles.skeletonLines}>
                <View
                  style={[styles.skeletonLine, { width: "70%", backgroundColor: colors.BORDER }]}
                />
                <View
                  style={[
                    styles.skeletonLine,
                    { width: "45%", backgroundColor: colors.BORDER, marginTop: 8 },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[styles.container, { backgroundColor: colors.BACKGROUND, paddingTop: insets.top }]}
    >
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.BACKGROUND }}
      >
        <Image
          source={displayImage}
          style={styles.headerImage}
          contentFit="cover"
          transition={500}
        />

        <LocationStatus
          effectiveLocation={effectiveLocation}
          isFinished={isFinished}
          isDark={isDark}
          onRefresh={() => refreshLocation(true)}
          coordinateSource={currentSource}
        />

        <View style={[styles.scrollContentContainer, { backgroundColor: colors.BACKGROUND }]}>
          <View style={styles.mainHeader}>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerTitleTextBlock}>
                <Text
                  style={[
                    styles.tripNameText,
                    { color: colors.PRIMARY },
                    isFinished && { color: colors.MUTED_TEXT },
                  ]}
                >
                  {activeTrip?.tripPlan?.tripName}
                </Text>
              </View>

              {isFinished ? (
                <View
                  style={[
                    styles.archivedBadge,
                    { backgroundColor: isDark ? "#1A1A1A" : "#F1F5F9", borderColor: colors.BORDER },
                  ]}
                >
                  <Text style={[styles.archivedBadgeText, { color: colors.MUTED_TEXT }]}>
                    ARCHIVED
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.concludeBtn,
                    {
                      backgroundColor: isDark
                        ? "rgba(212,175,55,0.12)"
                        : "rgba(212,175,55,0.10)",
                      borderColor: isDark ? "rgba(212,175,55,0.35)" : "rgba(212,175,55,0.4)",
                    },
                  ]}
                  onPress={() => setShowConcludeAlert(true)}
                  disabled={concluding}
                  accessibilityLabel="Conclude Journey"
                >
                  <Ionicons
                    name={concluding ? "hourglass-outline" : "flag-outline"}
                    size={13}
                    color="#D4AF37"
                  />
                  <Text style={styles.concludeBtnText}>{concluding ? "Saving…" : "Conclude"}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={styles.pathLabelRow}>
            <Text style={[styles.sectionLabel, { color: colors.MUTED_TEXT }]}>PLANNED ROUTE</Text>
            <View style={[styles.divider, { backgroundColor: colors.BORDER }]} />
          </View>

          {sections.active.length > 0 ? (
            <>
              {sections.active.map((item, index) => {
                const vs = visibilityMap[index];
                if (vs === "locked") return null;
                return (
                  <PlannerItem
                    key={`active-${item.originalIndex}`}
                    item={item}
                    index={index}
                    isFinished={isFinished}
                    isDark={isDark}
                    colors={colors}
                    sections={sections}
                    processingIndex={processingIndex}
                    visibilityState={vs}
                    onMarkAsDone={handleMarkAsDone}
                    onSkip={handleSkipPlace}
                    onOpenNavigation={openNavigation}
                    onFindFood={findNearbyFood}
                  />
                );
              })}

              {lockedCount > 0 && (
                <LockedSight count={lockedCount} isDark={isDark} colors={colors} />
              )}
            </>
          ) : (
            <View style={styles.emptyView}>
              <Ionicons name="checkmark-done-circle" size={40} color="#10B981" />
              <Text style={styles.emptyText}>All tasks completed for now!</Text>
            </View>
          )}

          {/* Spontaneous Detours Section */}
          <View style={[styles.pathLabelRow, { marginTop: 30 }]}>
            <Text style={[styles.sectionLabel, { color: colors.MUTED_TEXT }]}>
              SPONTANEOUS DETOURS
            </Text>
            <View style={[styles.divider, { backgroundColor: colors.BORDER }]} />
          </View>

          {/* Glowing Space Voice Search Orb */}
          <View style={styles.spaceVoiceContainer}>
            <MotiView
              from={{ scale: 0.85, opacity: 0.5 } as any}
              animate={{ scale: 1.3, opacity: 0 } as any}
              transition={{
                type: "timing",
                duration: 2500,
                loop: true,
              }}
              style={[styles.spaceOrbPulse, { borderColor: colors.GOLD }]}
            />
            
            <MotiView
              from={{ rotate: "0deg" } as any}
              animate={{ rotate: "360deg" } as any}
              transition={{
                type: "timing",
                duration: 10000,
                loop: true,
                repeatReverse: false,
              }}
              style={styles.spaceOrbOuterRing}
            >
              <LinearGradient
                colors={["rgba(124, 58, 237, 0.8)", "rgba(79, 70, 229, 0)", "rgba(212, 175, 55, 0.8)"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFillObject}
              />
            </MotiView>

            <TouchableOpacity 
              activeOpacity={0.85}
              onPress={() => handleStartVoiceListening()}
              style={styles.spaceOrbInner}
            >
              <LinearGradient
                colors={isDark ? ["#2E1065", "#0F172A", "#1E1B4B"] : ["#4F46E5", "#312E81", "#1E1B4B"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.spaceOrbGradient}
              >
                <Ionicons name="planet" size={18} color="rgba(255,255,255,0.2)" style={{ position: "absolute", top: 12, left: 12 }} />
                <Ionicons name="star" size={12} color="rgba(212,175,55,0.4)" style={{ position: "absolute", bottom: 18, right: 18 }} />
                <Ionicons name="mic" size={42} color={colors.GOLD} />
              </LinearGradient>
            </TouchableOpacity>

            <Text style={[styles.spaceOrbText, { color: colors.TEXT }]}>
              Tap to Ask Safar AI
            </Text>
          </View>

          {/* Optional Text Input below */}
          <View style={[styles.fallbackSearchWrapper, { backgroundColor: colors.SURFACE, borderColor: colors.BORDER }]}>
            <Ionicons name="search" size={16} color={colors.MUTED_TEXT} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.fallbackSearchInput, { color: colors.TEXT }]}
              placeholder="Or type a place manually..."
              placeholderTextColor={colors.MUTED_TEXT}
              value={detourQuery}
              onChangeText={setDetourQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {detourQuery.length > 0 && (
              <TouchableOpacity onPress={() => setDetourQuery("")} style={{ padding: 4 }}>
                <Ionicons name="close-circle" size={18} color={colors.MUTED_TEXT} />
              </TouchableOpacity>
            )}
          </View>

          {/* Google Maps Commercial Query Banner */}
          {isCommercialQuery && (
            <TouchableOpacity
              onPress={handleOpenGoogleMapsForQuery}
              style={[
                styles.googleMapsBanner,
                {
                  backgroundColor: isDark ? "rgba(212,175,55,0.08)" : "rgba(212,175,55,0.05)",
                  borderColor: isDark ? "rgba(212,175,55,0.25)" : "rgba(212,175,55,0.3)"
                }
              ]}
            >
              <View style={styles.googleMapsBannerContent}>
                <Ionicons name="map-outline" size={18} color={colors.GOLD} style={{ marginRight: 4 }} />
                <Text style={[styles.googleMapsBannerText, { color: colors.TEXT, flex: 1 }]}>
                  Safar AI: Commercial query. Click here to show results for <Text style={{ fontFamily: "outfitBold", color: colors.GOLD }}>"{detourQuery}"</Text> on Google Maps.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.GOLD} />
            </TouchableOpacity>
          )}

          {/* Voice Search Listening Modal */}
          <Modal
            visible={isListening}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setIsListening(false)}
          >
            <BlurView intensity={90} tint="dark" style={styles.listeningOverlay}>
              <View style={styles.listeningContent}>
                <Text style={styles.listeningTitle}>Safar Voice Search</Text>
                <Text style={styles.listeningSubtitle}>
                  Speak now to filter detours or type query
                </Text>

                {/* Glowing Orb Animation representing the user's provided design */}
                <View style={styles.orbContainer}>
                  {/* Outer pulsing ring */}
                  <MotiView
                    from={{ scale: 0.8, opacity: 0.3 }}
                    animate={{ scale: 1.4, opacity: 0 }}
                    transition={{
                      type: "timing",
                      duration: 2500,
                      loop: true,
                      repeatReverse: false,
                    }}
                    style={[styles.orbPulse, { borderColor: colors.GOLD }]}
                  />
                  {/* Middle pulsing ring */}
                  <MotiView
                    from={{ scale: 0.9, opacity: 0.5 }}
                    animate={{ scale: 1.25, opacity: 0 }}
                    transition={{
                      type: "timing",
                      duration: 2000,
                      delay: 500,
                      loop: true,
                      repeatReverse: false,
                    }}
                    style={[styles.orbPulse, { borderColor: colors.GOLD }]}
                  />
                  {/* Inner glowing orb core with app color theme */}
                  <View style={[styles.orbCore, { backgroundColor: colors.GOLD }]}>
                    <Ionicons name="mic" size={32} color={colors.BACKGROUND} />
                  </View>
                </View>

                {/* Transcription display */}
                <View style={styles.transcriptionBox}>
                  <Text style={styles.transcriptionText}>
                    {voiceText || "Listening... speak now or type below"}
                  </Text>
                </View>

                {/* Hidden input field for native keyboard voice dictation focus */}
                <TextInput
                  ref={voiceInputRef}
                  style={styles.hiddenInput}
                  value={voiceText}
                  onChangeText={(text) => {
                    setVoiceText(text);
                  }}
                  placeholder="Start typing or use keyboard dictation..."
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  blurOnSubmit={false}
                  onSubmitEditing={() => handleFinishListening()}
                />

                <View style={styles.listeningActions}>
                  <TouchableOpacity
                    onPress={() => setIsListening(false)}
                    style={[styles.listenBtn, styles.cancelListenBtn]}
                  >
                    <Text style={styles.cancelListenText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleFinishListening()}
                    style={[styles.listenBtn, { backgroundColor: colors.GOLD }]}
                  >
                    <Text style={[styles.confirmListenText, { color: colors.BACKGROUND }]}>
                      Apply Query
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </BlurView>
          </Modal>

          {detoursLoading ? (
            <ActivityIndicator size="small" color={colors.GOLD} style={{ marginVertical: 20 }} />
          ) : detours && detours.length > 0 ? (
            <View style={styles.detoursContainer}>
              {remainingBudget !== null && (
                <View style={[styles.budgetBanner, { backgroundColor: remainingBudget < 0 ? "rgba(239, 68, 68, 0.1)" : "rgba(16, 185, 129, 0.1)", borderColor: remainingBudget < 0 ? "rgba(239,68,68,0.2)" : "rgba(16,185,129,0.2)" }]}>
                  <Ionicons
                    name={remainingBudget < 0 ? "warning-outline" : "wallet-outline"}
                    size={16}
                    color={remainingBudget < 0 ? "#EF4444" : "#10B981"}
                  />
                  <Text style={[styles.budgetText, { color: remainingBudget < 0 ? "#EF4444" : "#10B981" }]}>
                    Remaining Budget: {remainingBudget < 0 ? `-₹${Math.abs(remainingBudget)} (Overspent!)` : `₹${remainingBudget}`}
                  </Text>
                </View>
              )}

              {(detourQuery.trim().length > 0 ? detours : detours.slice(0, 5)).map((detour) => (
                <View key={detour.xid} style={[styles.detourCard, { backgroundColor: colors.SURFACE, borderColor: colors.BORDER }]}>
                  <View style={styles.detourHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.detourName, { color: colors.TEXT }]}>{detour.name || "Local Detour"}</Text>
                      <Text style={[styles.detourSub, { color: colors.MUTED_TEXT }]}>
                        {detour.distance_km ? `${detour.distance_km} km away • ` : ""}{detour.cost_tier}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => handleSpeakGuide(detour.name, detour.xid)}
                      style={[styles.audioBtn, { backgroundColor: playingNarrationXid === detour.xid ? colors.GOLD : colors.GOLD_MUTED }]}
                    >
                      <Ionicons
                        name={playingNarrationXid === detour.xid ? "volume-medium" : "volume-mute-outline"}
                        size={18}
                        color={playingNarrationXid === detour.xid ? colors.BACKGROUND : colors.GOLD}
                      />
                    </TouchableOpacity>
                  </View>

                  {detour.budget_warning && (
                    <View style={styles.warningBadge}>
                      <Ionicons name="alert-circle" size={12} color="#F59E0B" />
                      <Text style={styles.warningText}>Budget Alert: Might exceed your wallet limit</Text>
                    </View>
                  )}

                  <View style={styles.voteBar}>
                    <Text style={[styles.voteTitle, { color: colors.MUTED_TEXT }]}>Cooperative Voting</Text>
                    <View style={styles.voteActions}>
                      <TouchableOpacity
                        onPress={() => handleVote(detour.xid, 1)}
                        style={[styles.voteButton, detour.my_vote === 1 && { backgroundColor: "rgba(16, 185, 129, 0.1)" }]}
                      >
                        <Ionicons
                          name={detour.my_vote === 1 ? "arrow-up-circle" : "arrow-up-circle-outline"}
                          size={18}
                          color={detour.my_vote === 1 ? "#10B981" : colors.MUTED_TEXT}
                        />
                        <Text style={[styles.voteCount, detour.my_vote === 1 && { color: "#10B981" }]}>{detour.upvotes}</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleVote(detour.xid, -1)}
                        style={[styles.voteButton, detour.my_vote === -1 && { backgroundColor: "rgba(239, 68, 68, 0.1)" }]}
                      >
                        <Ionicons
                          name={detour.my_vote === -1 ? "arrow-down-circle" : "arrow-down-circle-outline"}
                          size={18}
                          color={detour.my_vote === -1 ? "#EF4444" : colors.MUTED_TEXT}
                        />
                        <Text style={[styles.voteCount, detour.my_vote === -1 && { color: "#EF4444" }]}>{detour.downvotes}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.noDetoursText, { color: colors.MUTED_TEXT }]}>No spontaneous detours found nearby.</Text>
          )}

          {sections.completed.length > 0 && (
            <>
              <View style={[styles.pathLabelRow, { marginTop: 40 }]}>
                <Text style={[styles.sectionLabel, { color: colors.MUTED_TEXT }]}>
                  COMPLETED SIGHTS
                </Text>
                <View style={[styles.divider, { backgroundColor: colors.BORDER }]} />
              </View>
              {sections.completed.map((item, index) => (
                <PlannerItem
                  key={`completed-${item.originalIndex}`}
                  item={item}
                  index={index}
                  isCompleted
                  isFinished={isFinished}
                  isDark={isDark}
                  colors={colors}
                  sections={sections}
                  processingIndex={processingIndex}
                  onMarkAsDone={handleMarkAsDone}
                  onOpenNavigation={openNavigation}
                  onFindFood={findNearbyFood}
                />
              ))}
            </>
          )}
        </View>
      </ScrollView>

      <SafarAlert
        visible={showLocationAlert}
        title={isLocationBlocked ? "Location Access Blocked" : "Enable Location"}
        message={
          isLocationBlocked
            ? "You've disabled location access. Please enable it in your device settings to see distance to sights and use navigation."
            : "Safar needs your location to calculate real-time distances to sights and provide navigation for your trip."
        }
        type={isLocationBlocked ? "error" : "confirm"}
        confirmText={isLocationBlocked ? "Open Settings" : "Enable GPS"}
        onConfirm={() => {
          setShowLocationAlert(false);
          if (isLocationBlocked) {
            Linking.openSettings();
          } else {
            refreshLocation(true);
          }
        }}
        onCancel={() => setShowLocationAlert(false)}
      />

      <SafarAlert
        visible={showConcludeAlert}
        title="Conclude Journey"
        message="This will lock your itinerary and archive your progress. Unvisited sights will be removed from view. This cannot be undone."
        type="confirm"
        confirmText="Conclude"
        cancelText="Not Yet"
        onConfirm={handleConfirmConclude}
        onCancel={() => setShowConcludeAlert(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: {
    justifyContent: "center",
  },
  loadingContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    gap: 0,
  },
  loadingTitle: {
    fontFamily: "playfairBold",
    fontSize: 22,
    lineHeight: 28,
    marginBottom: 6,
  },
  loadingSubtitle: {
    fontFamily: "outfit",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 40,
  },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    marginBottom: 24,
    gap: 14,
  },
  skeletonDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  skeletonLines: {
    flex: 1,
  },
  skeletonLine: {
    height: 12,
    borderRadius: 6,
  },
  headerImage: { width: "100%", height: height * 0.4 },
  scrollContentContainer: {
    paddingHorizontal: 0,
    minHeight: height,
    marginTop: -5,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingBottom: 100,
  },
  mainHeader: { marginBottom: 20, paddingLeft: 16, paddingRight: 20 },
  tripNameText: {
    fontFamily: "playfairBold",
    fontSize: 28,
  },
  sectionLabel: {
    fontFamily: "outfitBold",
    fontSize: 11,
    letterSpacing: 2,
    marginRight: 12,
  },
  pathLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 25,
    paddingLeft: 16,
    paddingRight: 20,
  },
  divider: { flex: 1, height: 1 },
  emptyView: { alignItems: "center", padding: 40 },
  emptyText: { fontFamily: "outfitMedium", color: "#94A3B8", marginTop: 10 },
  headerTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 20,
  },
  headerTitleTextBlock: {
    flex: 1,
    marginRight: 12,
  },
  archivedBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  archivedBadgeText: {
    fontFamily: "outfitBold",
    fontSize: 10,
    letterSpacing: 1,
  },
  concludeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  concludeBtnText: {
    fontFamily: "outfitBold",
    fontSize: 11,
    color: "#D4AF37",
    letterSpacing: 0.5,
  },
  detoursContainer: {
    paddingHorizontal: 16,
    marginBottom: 20,
    gap: 15,
  },
  budgetBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 5,
  },
  budgetText: {
    fontFamily: "outfitMedium",
    fontSize: 13,
  },
  detourCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  detourHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  detourName: {
    fontFamily: "outfitBold",
    fontSize: 16,
    lineHeight: 20,
  },
  detourSub: {
    fontFamily: "outfitMedium",
    fontSize: 12,
    marginTop: 2,
  },
  audioBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  warningBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(245, 158, 11, 0.08)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  warningText: {
    fontFamily: "outfit",
    fontSize: 11,
    color: "#D4AF37",
  },
  voteBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
    paddingTop: 10,
    marginTop: 5,
  },
  voteTitle: {
    fontFamily: "outfitMedium",
    fontSize: 12,
  },
  voteActions: {
    flexDirection: "row",
    gap: 12,
  },
  voteButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  voteCount: {
    fontFamily: "outfitBold",
    fontSize: 12,
  },
  noDetoursText: {
    fontFamily: "outfit",
    fontSize: 13,
    textAlign: "center",
    marginVertical: 15,
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    height: 46,
    marginBottom: 15,
  },
  searchInput: {
    flex: 1,
    fontFamily: "outfit",
    fontSize: 14,
  },
  googleMapsBanner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  googleMapsBannerContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  googleMapsBannerText: {
    fontFamily: "outfitMedium",
    fontSize: 13,
    lineHeight: 18,
  },
  listeningOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  listeningContent: {
    width: "85%",
    backgroundColor: "rgba(18, 18, 18, 0.95)",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  listeningTitle: {
    fontFamily: "outfitBold",
    fontSize: 20,
    color: "#FFFFFF",
    marginBottom: 6,
  },
  listeningSubtitle: {
    fontFamily: "outfit",
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.6)",
    textAlign: "center",
    marginBottom: 20,
  },
  orbContainer: {
    width: 120,
    height: 120,
    justifyContent: "center",
    alignItems: "center",
    marginVertical: 20,
  },
  orbPulse: {
    position: "absolute",
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2.5,
  },
  orbCore: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#D4AF37",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 15,
    elevation: 8,
  },
  spaceVoiceContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 35,
    position: "relative",
  },
  spaceOrbPulse: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
  },
  spaceOrbOuterRing: {
    position: "absolute",
    width: 140,
    height: 140,
    borderRadius: 70,
    overflow: "hidden",
    opacity: 0.4,
  },
  spaceOrbInner: {
    width: 100,
    height: 100,
    borderRadius: 50,
    shadowColor: "#7C3AED",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 12,
  },
  spaceOrbGradient: {
    width: "100%",
    height: "100%",
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(212, 175, 55, 0.4)",
  },
  spaceOrbText: {
    fontFamily: "outfitBold",
    fontSize: 16,
    marginTop: 20,
    letterSpacing: 0.5,
  },
  fallbackSearchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    marginHorizontal: 20,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 30,
  },
  fallbackSearchInput: {
    flex: 1,
    fontFamily: "outfit",
    fontSize: 14,
  },
  transcriptionBox: {
    width: "100%",
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderRadius: 12,
    padding: 16,
    marginVertical: 15,
    minHeight: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  transcriptionText: {
    fontFamily: "outfitMedium",
    fontSize: 15,
    color: "#FFFFFF",
    textAlign: "center",
    lineHeight: 20,
  },
  hiddenInput: {
    width: "100%",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 10,
    padding: 10,
    color: "#FFFFFF",
    fontFamily: "outfit",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 20,
  },
  listeningActions: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  listenBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelListenBtn: {
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  cancelListenText: {
    fontFamily: "outfitMedium",
    fontSize: 14,
    color: "#FFFFFF",
  },
  confirmListenText: {
    fontFamily: "outfitBold",
    fontSize: 14,
  },
});
