import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
  type ListRenderItem,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronLeft } from 'lucide-react-native';
import { colors, spacing } from '@davao-bank/shared';
import type { RootStackParamList } from '../../App';
import { MASCOT_BANTAY } from '../assets/illustrations';
import { useConfirmSheet } from '../hooks/useConfirmSheet';
import {
  SECURITY_TIMELINE_MAX_ROWS,
  fetchSecurityTimeline,
  markEventRpc,
  phase8UserMessage,
  type SecurityEvent,
} from '../hooks/usePhase8Contracts';
import {
  EmptyState,
  FilterChips,
  LIST_ROW_MIN_HEIGHT,
  ListHairline,
  Pressable,
  Screen,
  SecurityTimelineRow,
  Skeleton,
  Text,
  useToast as useComponentToast,
} from '../components';
import {
  SECURITY_ACTIVITY_FILTERS,
  TIMELINE_PAGE_SIZE,
  filterSecurityGroups,
  groupSecurityEvents,
  type SecurityActivityFilter,
  type SecurityTimelineGroup,
} from '../utils/securityTimeline';

const DISCLAIMER = "Bantay AI can make mistakes. It can't move money.";

export function SecurityActivityScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useComponentToast();
  const { showConfirmation, confirmSheet } = useConfirmSheet();

  const [filter, setFilter] = useState<SecurityActivityFilter>('all');
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const loadSeqRef = useRef(0);

  const load = useCallback(
    async (targetPage: number, mode: 'initial' | 'more' | 'refresh' = 'initial') => {
      const seq = ++loadSeqRef.current;
      if (mode === 'refresh') setRefreshing(true);
      else if (targetPage === 1) setLoading(true);
      else setLoadingMore(true);

      const offset = (targetPage - 1) * TIMELINE_PAGE_SIZE;
      const result = await fetchSecurityTimeline({
        limit: TIMELINE_PAGE_SIZE,
        offset,
      });
      if (seq !== loadSeqRef.current) return;

      if (result.error) {
        setError(phase8UserMessage(result.error));
        if (targetPage === 1) setEvents([]);
        setHasMore(false);
      } else {
        const rows = result.data;
        setEvents((current) => {
          if (targetPage === 1) return rows;
          const seen = new Set(current.map((event) => event.id));
          return [...current, ...rows.filter((event) => !seen.has(event.id))];
        });
        setHasMore(
          rows.length === TIMELINE_PAGE_SIZE &&
            offset + rows.length < SECURITY_TIMELINE_MAX_ROWS
        );
        setError(null);
      }

      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    },
    []
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  const groups = useMemo(
    () => filterSecurityGroups(groupSecurityEvents(events), filter),
    [events, filter]
  );

  const handleMarkEvent = async (
    eventId: string,
    status: 'confirmed_me' | 'reported_not_me'
  ) => {
    try {
      const { error: rpcError } = await markEventRpc(eventId, status);
      if (rpcError) {
        toast.show(phase8UserMessage(rpcError), 'error');
        return;
      }
      toast.show(status === 'confirmed_me' ? 'Confirmed as you' : 'Reported activity');
      setExpandedGroupId(null);
      setPage(1);
      await load(1, 'refresh');
    } catch (err) {
      toast.show(phase8UserMessage(err), 'error');
    }
  };

  const handleReportNotMe = (event: SecurityEvent) => {
    showConfirmation({
      title: 'Report suspicious activity',
      image: MASCOT_BANTAY,
      message: 'Reporting this will lock your account to protect your money.',
      confirmLabel: 'Report & lock',
      cancelLabel: 'Cancel',
      destructive: true,
      onConfirm: async () => {
        await handleMarkEvent(event.id, 'reported_not_me');
      },
    });
  };

  const handleFilter = (next: SecurityActivityFilter) => {
    if (next === filter) return;
    setFilter(next);
    setExpandedGroupId(null);
    setPage(1);
    return load(1, 'refresh');
  };

  const handleRefresh = () => {
    setExpandedGroupId(null);
    setPage(1);
    return load(1, 'refresh');
  };

  const handleEndReached = () => {
    if (loading || loadingMore || !hasMore) return Promise.resolve();
    const next = page + 1;
    setPage(next);
    return load(next, 'more');
  };

  const renderRow: ListRenderItem<SecurityTimelineGroup> = ({ item, index }) => (
    <View>
      {index > 0 ? <ListHairline /> : null}
      <SecurityTimelineRow
        group={item}
        expanded={expandedGroupId === item.id}
        onToggle={() =>
          setExpandedGroupId((current) => (current === item.id ? null : item.id))
        }
        onConfirm={(eventId) => void handleMarkEvent(eventId, 'confirmed_me')}
        onReport={handleReportNotMe}
      />
    </View>
  );

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={handleRefresh}
      tintColor={colors.primary}
    />
  );

  return (
    <Screen style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.backButton}
        >
          <ChevronLeft size={24} color={colors.primary} />
        </Pressable>
        <Text variant="h1" accessibilityRole="header">
          Security activity
        </Text>
        <Text
          variant="caption"
          color={colors.textMuted}
          testID="security-activity-disclaimer"
        >
          {DISCLAIMER}
        </Text>
        <FilterChips
          options={SECURITY_ACTIVITY_FILTERS.map((option) => ({
            id: option.id,
            label: option.label,
          }))}
          selectedId={filter}
          onSelect={handleFilter}
        />
      </View>

      {loading ? (
        <View style={styles.body} testID="security-activity-skeleton">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton
              key={index}
              width="100%"
              height={LIST_ROW_MIN_HEIGHT}
              style={styles.skeleton}
            />
          ))}
        </View>
      ) : (
        <FlatList
          testID="security-activity-list"
          data={groups}
          keyExtractor={(item) => item.id}
          renderItem={renderRow}
          initialNumToRender={TIMELINE_PAGE_SIZE}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            error ? (
              <View style={styles.inlineError} accessibilityRole="alert">
                <Text variant="caption" color={colors.redText}>
                  {error}
                </Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState
              scrollable={false}
              title={
                filter === 'needs' ? 'Nothing needs attention' : 'No security events'
              }
              description={
                filter === 'all'
                  ? 'Security events and alerts will appear here.'
                  : 'Try another filter to see more activity.'
              }
            />
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footer}>
                <Skeleton width="100%" height={LIST_ROW_MIN_HEIGHT} />
              </View>
            ) : hasMore && groups.length > 0 ? (
              <View style={styles.footer}>
                <Text variant="caption" color={colors.textMuted}>
                  Loading more activity…
                </Text>
              </View>
            ) : undefined
          }
        />
      )}
      {confirmSheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.canvas,
  },
  header: {
    gap: spacing.sm,
    paddingHorizontal: spacing.screenSide,
    paddingTop: spacing.md,
    paddingBottom: spacing.base,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  backButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginLeft: -spacing.sm,
  },
  body: {
    flex: 1,
    gap: spacing.sm,
    padding: spacing.screenSide,
  },
  skeleton: {
    borderRadius: 16,
  },
  listContent: {
    flexGrow: 1,
    padding: spacing.screenSide,
  },
  inlineError: {
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: 12,
    backgroundColor: colors.tintRed,
  },
  footer: {
    paddingVertical: spacing.base,
  },
});
