import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ShieldCheck,
  Lock,
  KeyRound,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  Info,
  Sliders,
} from 'lucide-react-native';
import {
  colors,
  spacing,
  radius,
  formatCentavosToPHP,
  phpToCentavos,
} from '@davao-bank/shared';
import type { RootStackParamList } from '../../App';
import { MASCOT_BANTAY } from '../assets/illustrations';
import { supabase } from '../lib/supabase';
import { useAppLock } from '../context/AppLockContext';
import { useSettings } from '../context/SettingsContext';
import { useTotpPrompt } from '../context/PasswordPromptContext';
import { useInFlightGuard } from '../hooks/useInFlightGuard';
import { retryStepUp } from '../utils/stepUpRetry';
import { useConfirmSheet } from '../hooks/useConfirmSheet';
import {
  DAILY_LIMIT_MIN_CENTAVOS,
  DAILY_LIMIT_MAX_CENTAVOS,
  fetchSecuritySettings,
  setDailyLimitRpc,
  lockMyAccountRpc,
  requestUnlockRpc,
  completeUnlockRpc,
  fetchSecurityTimeline,
  markEventRpc,
  explainBantayEvent,
  phase8UserMessage,
  type SecuritySettings,
  type SecurityEvent,
} from '../hooks/usePhase8Contracts';
import {
  TIMELINE_PREVIEW_ROWS,
  formatEventTime,
  groupNeedsAttention,
  groupSecurityEvents,
  type SecurityTimelineGroup,
} from '../utils/securityTimeline';
import {
  PROTECTIVE_FREEZE_BODY,
  PROTECTIVE_FREEZE_TITLE,
  isProtectiveFreeze,
} from '../utils/protectiveFreeze';
import {
  FeatureScreen,
  Text,
  Card,
  Button,
  AmountInput,
  AmountText,
  EmptyState,
  Skeleton,
  Pressable,
  GroupedList,
  ListHairline,
  groupedListStyles,
  LIST_ICON_SIZE,
  LIST_DISC_SIZE,
  SecurityTimelineRow,
  useToast as useComponentToast,
} from '../components';
import { StepUpSetupLink } from '../components/StepUpSetupLink';

const BAR_HEIGHT = 8;
const SKELETON_CARD_HEIGHT = 180;
const SKELETON_ROW_HEIGHT = 64;
const LIMIT_PRESETS = [10000, 50000, 100000, 500000];
const MAX_AI_EXPLANATIONS_PER_LOAD = 5;

type TwoStepState = 'on' | 'off' | 'unknown';

function normalizeReturnedSettings(
  raw: unknown,
  fallbackLimit: number,
  previous: SecuritySettings
): SecuritySettings {
  const row = (Array.isArray(raw) ? raw[0] : raw) as
    Partial<SecuritySettings> | null | undefined;
  if (row && typeof row.daily_transfer_limit_centavos !== 'undefined') {
    return {
      daily_transfer_limit_centavos: Number(row.daily_transfer_limit_centavos) || 0,
      spent_today_centavos: Number(row.spent_today_centavos) || 0,
      remaining_today_centavos: Number(row.remaining_today_centavos) || 0,
      locked: Boolean(row.locked),
      unlock_after: typeof row.unlock_after === 'string' ? row.unlock_after : null,
      pending_limit_centavos:
        row.pending_limit_centavos != null ? Number(row.pending_limit_centavos) : null,
      pending_limit_effective_at:
        typeof row.pending_limit_effective_at === 'string'
          ? row.pending_limit_effective_at
          : null,
    };
  }
  const spent = previous.spent_today_centavos;
  return {
    daily_transfer_limit_centavos: fallbackLimit,
    spent_today_centavos: spent,
    remaining_today_centavos: Math.max(fallbackLimit - spent, 0),
    locked: previous.locked,
    unlock_after: previous.unlock_after,
    pending_limit_centavos: previous.pending_limit_centavos,
    pending_limit_effective_at: previous.pending_limit_effective_at,
  };
}

export function BantaySecurityScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useComponentToast();
  const appLock = useAppLock();
  const { hideBalance, confirmBiometricPayment } = useSettings();
  const promptTotp = useTotpPrompt();
  const guardSave = useInFlightGuard();
  const { showConfirmation, confirmSheet } = useConfirmSheet();

  const [settings, setSettings] = useState<SecuritySettings | null>(null);
  const [timeline, setTimeline] = useState<SecurityEvent[]>([]);
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [earlierExpanded, setEarlierExpanded] = useState(false);
  const [twoStep, setTwoStep] = useState<TwoStepState>('unknown');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [newLimitStr, setNewLimitStr] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [unlockActionLoading, setUnlockActionLoading] = useState(false);
  const [markingAllReviewed, setMarkingAllReviewed] = useState(false);

  const loadSeqRef = useRef(0);
  const markingAllReviewedRef = useRef(false);
  // Requested ids live for this screen session: a re-render or a fresh timeline
  // fetch must never re-request an event we already asked Bantay AI about.
  const requestedExplanationsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const [secRes, mfaRes, timelineRes] = await Promise.all([
        fetchSecuritySettings(),
        supabase.auth.mfa.listFactors(),
        fetchSecurityTimeline(50),
      ]);
      if (seq !== loadSeqRef.current) return;

      if (secRes.error) {
        setSettings(null);
        setLoadError(phase8UserMessage(secRes.error));
      } else {
        setSettings(secRes.data);
      }

      if (!timelineRes.error && timelineRes.data) {
        setTimeline(timelineRes.data);
      } else {
        setTimeline([]);
      }

      if (!mfaRes.error && mfaRes.data) {
        setTwoStep(
          mfaRes.data.totp.some((factor) => factor.status === 'verified') ? 'on' : 'off'
        );
      } else {
        setTwoStep('unknown');
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setSettings(null);
      setLoadError(phase8UserMessage(err));
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // The timeline always shows the curated template. For rows with no stored
  // explanation, ask Bantay AI once and replace that row only on success.
  useEffect(() => {
    if (loading || timeline.length === 0) return;
    const pending = timeline
      .filter(
        (event) => !event.explanation && !requestedExplanationsRef.current.has(event.id)
      )
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, MAX_AI_EXPLANATIONS_PER_LOAD);
    if (pending.length === 0) return;

    pending.forEach((event) => requestedExplanationsRef.current.add(event.id));
    pending.forEach((event) => {
      void explainBantayEvent(event.id).then((result) => {
        if (!isMountedRef.current || result.error) return;
        const text = result.explanation;
        if (!text) return;
        setTimeline((current) =>
          current.map((item) =>
            item.id === event.id
              ? {
                  ...item,
                  explanation: text,
                  explanation_source:
                    result.explanation_source === 'ai' ? 'ai' : 'template',
                }
              : item
          )
        );
      });
    });
  }, [loading, timeline]);

  const handleLockAccount = () => {
    showConfirmation({
      title: 'Lock account',
      image: MASCOT_BANTAY,
      message:
        'Locked accounts can’t send or receive money until they are unlocked. Scheduled payments pause while locked.',
      confirmLabel: 'Lock account',
      cancelLabel: 'Cancel',
      destructive: true,
      onConfirm: async () => {
        try {
          const { error } = await lockMyAccountRpc();
          if (error) {
            toast.show(phase8UserMessage(error), 'error');
          } else {
            toast.show('Account locked.', 'error');
            await load();
          }
        } catch (err) {
          toast.show(phase8UserMessage(err), 'error');
        }
      },
    });
  };

  const handleRequestUnlock = async () => {
    setUnlockActionLoading(true);
    try {
      const bioResult = await confirmBiometricPayment({
        title: 'Request unlock',
        message: 'Confirm your identity to request unlocking your account.',
      });
      if (!bioResult.success) {
        if (bioResult.cancelled) {
          toast.show('Unlock request was cancelled.', 'info');
        } else {
          toast.show(bioResult.error || 'Authorization failed.', 'error');
        }
        return;
      }
      const { data, error } = await retryStepUp(() => requestUnlockRpc(), promptTotp);
      if (error) {
        toast.show(phase8UserMessage(error), 'error');
      } else {
        toast.show('Unlock requested. 1-hour wait started.');
        if (data) setSettings(data);
        else await load();
      }
    } catch (err) {
      toast.show(phase8UserMessage(err), 'error');
    } finally {
      setUnlockActionLoading(false);
    }
  };

  const handleCompleteUnlock = async () => {
    setUnlockActionLoading(true);
    try {
      const bioResult = await confirmBiometricPayment({
        title: 'Unlock account',
        message: 'Confirm your identity to unlock your account.',
      });
      if (!bioResult.success) {
        if (bioResult.cancelled) {
          toast.show('Unlock was cancelled.', 'info');
        } else {
          toast.show(bioResult.error || 'Authorization failed.', 'error');
        }
        return;
      }
      const { data, error } = await retryStepUp(() => completeUnlockRpc(), promptTotp);
      if (error) {
        toast.show(phase8UserMessage(error), 'error');
      } else {
        toast.show('Account unlocked. Outgoing money is available.');
        if (data) setSettings(data);
        else await load();
      }
    } catch (err) {
      toast.show(phase8UserMessage(err), 'error');
    } finally {
      setUnlockActionLoading(false);
    }
  };

  const handleMarkEvent = async (
    eventId: string,
    status: 'confirmed_me' | 'reported_not_me'
  ) => {
    try {
      const { error } = await markEventRpc(eventId, status);
      if (error) {
        toast.show(phase8UserMessage(error), 'error');
      } else {
        toast.show(status === 'confirmed_me' ? 'Confirmed as you' : 'Reported activity');
        setExpandedGroupId(null);
        await load();
      }
    } catch (err) {
      toast.show(phase8UserMessage(err), 'error');
    }
  };

  const handleReportNotMe = (event: SecurityEvent) => {
    showConfirmation({
      title: 'Report suspicious activity',
      message: 'Reporting this will lock your account to protect your money.',
      confirmLabel: 'Report & lock',
      cancelLabel: 'Cancel',
      destructive: true,
      onConfirm: async () => {
        await handleMarkEvent(event.id, 'reported_not_me');
      },
    });
  };

  /**
   * Uses the existing per-event `confirmed_me` path — no new backend call.
   * One busy state, sequential calls, one reload and one aggregate toast;
   * individual results never toast or reload the screen.
   */
  const handleMarkAllReviewed = () => {
    if (markingAllReviewedRef.current) return;
    const eventIds = attentionGroups
      .map((group) => group.openEvent?.id)
      .filter((id): id is string => Boolean(id));
    if (eventIds.length === 0) return;
    showConfirmation({
      title: 'Mark all as reviewed?',
      message: `This confirms ${eventIds.length} ${
        eventIds.length === 1 ? 'event' : 'events'
      } as you. We’ll keep them in Earlier.`,
      confirmLabel: 'Mark as reviewed',
      cancelLabel: 'Cancel',
      onConfirm: async () => {
        if (markingAllReviewedRef.current) return;
        markingAllReviewedRef.current = true;
        setMarkingAllReviewed(true);
        let succeeded = 0;
        let failed = 0;
        try {
          for (const eventId of eventIds) {
            try {
              const { error } = await markEventRpc(eventId, 'confirmed_me');
              if (error) failed += 1;
              else succeeded += 1;
            } catch {
              failed += 1;
            }
          }
          setExpandedGroupId(null);
          await load();
          toast.show(
            failed > 0
              ? `Marked ${succeeded} as reviewed. ${failed} could not be marked.`
              : `Marked ${succeeded} as reviewed.`
          );
        } finally {
          markingAllReviewedRef.current = false;
          setMarkingAllReviewed(false);
        }
      },
    });
  };

  const renderTimelineRows = (groups: SecurityTimelineGroup[]) =>
    groups.map((group, index) => (
      <React.Fragment key={group.id}>
        {index > 0 ? <ListHairline /> : null}
        <SecurityTimelineRow
          group={group}
          expanded={expandedGroupId === group.id}
          onToggle={() =>
            setExpandedGroupId((current) => (current === group.id ? null : group.id))
          }
          onConfirm={(eventId) => void handleMarkEvent(eventId, 'confirmed_me')}
          onReport={handleReportNotMe}
        />
      </React.Fragment>
    ));

  const startEditing = () => {
    setInputError(null);
    setSaveError(null);
    if (settings && !hideBalance) {
      setNewLimitStr((settings.daily_transfer_limit_centavos / 100).toString());
    } else {
      setNewLimitStr('');
    }
    setIsEditing(true);
  };

  const cancelEditing = () => {
    if (saving) return;
    setIsEditing(false);
    setInputError(null);
    setSaveError(null);
    setNewLimitStr('');
  };

  const handleSelectPreset = (pesos: number) => {
    setNewLimitStr(pesos.toString());
    setInputError(null);
    setSaveError(null);
  };

  const handleSaveLimit = async () => {
    if (!settings) return;
    setInputError(null);
    setSaveError(null);

    const centavos = phpToCentavos(newLimitStr.trim());
    if (
      isNaN(centavos) ||
      centavos < DAILY_LIMIT_MIN_CENTAVOS ||
      centavos > DAILY_LIMIT_MAX_CENTAVOS
    ) {
      setInputError('Enter a limit between ₱1,000.00 and ₱500,000.00.');
      return;
    }

    if (centavos === settings.daily_transfer_limit_centavos) {
      setIsEditing(false);
      return;
    }

    setSaving(true);
    try {
      const bioMessage = `Confirm changing daily transfer limit to ${formatCentavosToPHP(centavos)}`;
      const bioResult = await confirmBiometricPayment({
        title: 'Change daily limit',
        message: bioMessage,
      });

      if (!bioResult.success) {
        setSaving(false);
        if (bioResult.cancelled) {
          setSaveError('Not authorized. Daily limit was not changed.');
        } else {
          setSaveError(bioResult.error || 'Authorization failed.');
        }
        return;
      }

      const { data, error } = await retryStepUp(
        () => setDailyLimitRpc(centavos),
        promptTotp
      );

      if (error) {
        setSaveError(phase8UserMessage(error));
        setSaving(false);
        return;
      }

      const updated = normalizeReturnedSettings(data, centavos, settings);
      setSettings(updated);
      setIsEditing(false);
      setSaving(false);
      toast.show('Daily limit updated');
    } catch (err) {
      setSaveError(phase8UserMessage(err));
      setSaving(false);
    }
  };

  const isOffline = loadError && loadError.toLowerCase().includes('offline');

  const twoStepSubtitle =
    twoStep === 'on'
      ? 'On · Authenticator app'
      : twoStep === 'off'
        ? 'Off · Recommended for security'
        : 'Loading…';

  const timelineGroups = useMemo(() => groupSecurityEvents(timeline), [timeline]);
  const attentionGroups = timelineGroups.filter(groupNeedsAttention);
  const earlierGroups = timelineGroups.filter((group) => !groupNeedsAttention(group));
  const attentionPreview = attentionGroups.slice(0, TIMELINE_PREVIEW_ROWS);
  const earlierPreview = earlierGroups.slice(
    0,
    Math.max(0, TIMELINE_PREVIEW_ROWS - attentionPreview.length)
  );

  const isLocked = Boolean(settings?.locked);
  const isProtective = isProtectiveFreeze(isLocked, timeline);
  const unlockAfterDate = settings?.unlock_after ? new Date(settings.unlock_after) : null;
  const isUnlockReady = unlockAfterDate ? unlockAfterDate.getTime() <= Date.now() : false;
  // The mascot is decorative; these live lines carry the state (spec §2.1).
  const heroLine = isProtective
    ? PROTECTIVE_FREEZE_TITLE
    : isLocked
      ? 'Bantay is guarding your locked account'
      : 'Bantay is watching your account';
  const heroSubline = isProtective
    ? 'Review what happened, then confirm it was you'
    : isLocked
      ? unlockAfterDate
        ? isUnlockReady
          ? 'Unlock request is ready'
          : `You can unlock at ${formatEventTime(settings?.unlock_after || '')}`
        : 'Locked for outgoing money'
      : settings?.pending_limit_centavos
        ? 'Limit change pending · Applies 12 h from request'
        : 'Outgoing transfers and bills are checked';

  return (
    <FeatureScreen title="Bantay security center" onBack={() => navigation.goBack()}>
      {isOffline ? (
        <View style={styles.offlineBanner}>
          <Text variant="caption" color={colors.ink}>
            You’re offline — data will refresh when you’re back
          </Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.content} testID="bantay-loading">
          <Skeleton
            height={SKELETON_CARD_HEIGHT}
            style={styles.skeleton}
            testID="bantay-status-skeleton"
          />
          <Skeleton
            height={SKELETON_CARD_HEIGHT}
            style={styles.skeleton}
            testID="bantay-skeleton-card"
          />
          <View style={styles.section}>
            <Skeleton height={SKELETON_ROW_HEIGHT} style={styles.skeleton} />
            <Skeleton height={SKELETON_ROW_HEIGHT} style={styles.skeleton} />
          </View>
        </View>
      ) : loadError && !settings ? (
        <View style={styles.content}>
          <EmptyState
            title="Security settings unavailable"
            description={loadError}
            actionTitle="Try again"
            onAction={() => void load()}
          />
        </View>
      ) : !settings ? (
        <View style={styles.content}>
          <EmptyState
            title="No security settings"
            description="Your security settings could not be found."
            actionTitle="Try again"
            onAction={() => void load()}
          />
        </View>
      ) : (
        <View style={styles.content}>
          {/* Mascot hero (spec §2.1). Static image, no animation. */}
          <View style={styles.heroRow}>
            <Image
              source={MASCOT_BANTAY}
              style={styles.heroImage}
              accessible={false}
              resizeMode="contain"
            />
            <View style={styles.heroText}>
              <Text variant="title" color={colors.ink} accessibilityRole="header">
                {heroLine}
              </Text>
              <Text variant="caption" color={colors.textSecondary}>
                {heroSubline}
              </Text>
              <Button
                title="Ask Bantay"
                accessibilityLabel="Ask Bantay"
                variant="secondary"
                onPress={() => navigation.navigate('BantayChat')}
                style={styles.askButton}
              />
            </View>
          </View>

          {/* Status Card (§1.1) */}
          <Card style={styles.statusCard}>
            <View style={styles.cardHeader}>
              <View
                style={[
                  groupedListStyles.disc,
                  isLocked ? styles.lockedDisc : styles.headerDisc,
                ]}
              >
                {isLocked ? (
                  <Lock size={LIST_ICON_SIZE} color={colors.redText} />
                ) : (
                  <ShieldCheck size={LIST_ICON_SIZE} color={colors.primary} />
                )}
              </View>
              <View style={styles.headerText}>
                <Text variant="title" color={colors.ink} accessibilityRole="header">
                  {isProtective
                    ? PROTECTIVE_FREEZE_TITLE
                    : isLocked
                      ? 'Account locked'
                      : 'Protected'}
                </Text>
                <Text variant="caption" color={colors.textSecondary}>
                  {isProtective
                    ? PROTECTIVE_FREEZE_BODY
                    : isLocked
                      ? unlockAfterDate
                        ? isUnlockReady
                          ? 'Unlock request is ready'
                          : `You can unlock at ${formatEventTime(settings.unlock_after || '')}`
                        : 'Locked for outgoing money'
                      : 'Outgoing transfers and bills are checked'}
                </Text>
              </View>
            </View>

            {settings.pending_limit_centavos ? (
              <View style={styles.pendingLimitRow}>
                <Info size={16} color={colors.orangeText} />
                <Text variant="caption" color={colors.orangeText} style={{ flex: 1 }}>
                  Limit change pending · Applies 12 h from request
                </Text>
              </View>
            ) : null}

            {isLocked ? (
              unlockAfterDate ? (
                <Button
                  title={isUnlockReady ? 'Unlock' : 'Unlock (countdown in progress)'}
                  variant={isUnlockReady ? 'primary' : 'secondary'}
                  disabled={!isUnlockReady || unlockActionLoading}
                  loading={unlockActionLoading}
                  onPress={handleCompleteUnlock}
                  accessibilityLabel="Unlock account"
                />
              ) : (
                <Button
                  title="Request unlock"
                  variant="secondary"
                  loading={unlockActionLoading}
                  onPress={handleRequestUnlock}
                  accessibilityLabel="Request unlock"
                />
              )
            ) : (
              <Button
                title="Lock my account"
                variant="destructive"
                onPress={handleLockAccount}
                accessibilityLabel="Lock my account"
              />
            )}
          </Card>

          {/* Daily Limit Card */}
          <Card style={styles.limitCard}>
            <View style={styles.cardHeader}>
              <View style={[groupedListStyles.disc, styles.headerDisc]}>
                <Sliders size={LIST_ICON_SIZE} color={colors.primary} />
              </View>
              <View style={styles.headerText}>
                <Text variant="title" color={colors.ink} accessibilityRole="header">
                  Daily transfer limit
                </Text>
                <Text variant="caption" color={colors.textSecondary}>
                  Applies to outgoing transfers and bill payments
                </Text>
              </View>
            </View>

            <View style={styles.limitAmountRow}>
              <AmountText
                amountCentavos={settings.daily_transfer_limit_centavos}
                hidden={hideBalance}
                variant="title"
                color={colors.ink}
                showSign={false}
              />
            </View>

            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${Math.min(
                      100,
                      Math.max(
                        0,
                        settings.daily_transfer_limit_centavos > 0
                          ? (settings.spent_today_centavos /
                              settings.daily_transfer_limit_centavos) *
                              100
                          : 0
                      )
                    )}%`,
                    backgroundColor:
                      settings.remaining_today_centavos <= 0
                        ? colors.redText
                        : colors.primary,
                  },
                ]}
              />
            </View>

            <View style={styles.metrics}>
              <View style={styles.metricRow}>
                <Text variant="caption" color={colors.textSecondary}>
                  Spent today
                </Text>
                <AmountText
                  amountCentavos={settings.spent_today_centavos}
                  hidden={hideBalance}
                  variant="caption"
                  color={colors.textSecondary}
                  showSign={false}
                />
              </View>
              <View style={styles.metricRow}>
                <Text variant="caption" color={colors.textSecondary}>
                  Remaining today
                </Text>
                <AmountText
                  amountCentavos={settings.remaining_today_centavos}
                  hidden={hideBalance}
                  variant="caption"
                  color={
                    settings.remaining_today_centavos <= 0
                      ? colors.redText
                      : colors.textSecondary
                  }
                  showSign={false}
                />
              </View>
            </View>

            {isEditing ? (
              <View style={styles.editSection}>
                <AmountInput
                  value={newLimitStr}
                  onChangeText={(val) => {
                    setNewLimitStr(val);
                    setInputError(null);
                    setSaveError(null);
                  }}
                  error={inputError || undefined}
                  presetChips={LIMIT_PRESETS}
                />

                {saveError ? (
                  <View style={styles.errorBanner}>
                    <AlertCircle size={16} color={colors.redText} />
                    <Text
                      variant="caption"
                      color={colors.redText}
                      style={styles.errorText}
                    >
                      {saveError}
                    </Text>
                  </View>
                ) : null}

                <StepUpSetupLink error={saveError} onClose={() => setSaveError(null)} />

                <View style={styles.editButtons}>
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={cancelEditing}
                    disabled={saving}
                    style={styles.halfBtn}
                  />
                  <Button
                    title="Save limit"
                    variant="primary"
                    onPress={() => void guardSave(handleSaveLimit)}
                    loading={saving}
                    style={styles.halfBtn}
                  />
                </View>
              </View>
            ) : (
              <Button
                title="Change daily limit"
                variant="secondary"
                onPress={startEditing}
              />
            )}
          </Card>

          {/* Security Timeline (§1.3) */}
          <View style={styles.section}>
            <Text variant="title" color={colors.ink} accessibilityRole="header">
              Security timeline
            </Text>
            {timelineGroups.length === 0 ? (
              <EmptyState
                scrollable={false}
                title="No security events yet"
                description="Security events and alerts will appear here."
              />
            ) : (
              <>
                {attentionPreview.length > 0 ? (
                  <View style={styles.timelineSection}>
                    <Text
                      variant="label"
                      color={colors.textSecondary}
                      accessibilityRole="header"
                    >
                      Needs your attention
                    </Text>
                    <GroupedList>{renderTimelineRows(attentionPreview)}</GroupedList>
                    {attentionGroups.length > 0 ? (
                      <Pressable
                        testID="mark-all-reviewed"
                        onPress={handleMarkAllReviewed}
                        disabled={markingAllReviewed}
                        accessibilityRole="button"
                        accessibilityState={{
                          disabled: markingAllReviewed,
                          busy: markingAllReviewed,
                        }}
                        accessibilityLabel={
                          markingAllReviewed
                            ? 'Marking as reviewed'
                            : 'Mark all as reviewed'
                        }
                        style={styles.reviewAllButton}
                      >
                        <Text variant="caption" color={colors.primary}>
                          {markingAllReviewed
                            ? 'Marking as reviewed…'
                            : 'Mark all as reviewed'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                {earlierGroups.length > 0 ? (
                  <View style={styles.timelineSection}>
                    <Pressable
                      onPress={() => setEarlierExpanded((current) => !current)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: earlierExpanded }}
                      accessibilityLabel={`Earlier, ${earlierGroups.length} events, ${
                        earlierExpanded ? 'Collapse' : 'Expand'
                      }`}
                      style={styles.sectionToggle}
                    >
                      <Text variant="label" color={colors.textSecondary}>
                        Earlier
                      </Text>
                      <ChevronDown
                        size={16}
                        color={colors.textSecondary}
                        style={
                          earlierExpanded ? styles.chevronOpen : styles.chevronClosed
                        }
                      />
                    </Pressable>
                    {earlierExpanded && earlierPreview.length > 0 ? (
                      <GroupedList>{renderTimelineRows(earlierPreview)}</GroupedList>
                    ) : null}
                  </View>
                ) : null}
                <Button
                  title="See all activity"
                  variant="secondary"
                  onPress={() => navigation.navigate('SecurityActivity')}
                  style={styles.seeAllButton}
                />
              </>
            )}
            <GroupedList>
              <Pressable
                onPress={() => navigation.navigate('BantayChat')}
                feedbackType="highlight"
                accessibilityRole="button"
                accessibilityLabel="Ask Bantay, Questions about your security"
                style={groupedListStyles.row}
              >
                <Image
                  source={MASCOT_BANTAY}
                  style={styles.askAvatar}
                  accessible={false}
                  resizeMode="contain"
                />
                <View style={styles.rowText}>
                  <Text variant="bodyStrong" color={colors.ink}>
                    Ask Bantay
                  </Text>
                  <Text variant="caption" color={colors.textSecondary}>
                    Questions about your security
                  </Text>
                </View>
                <ChevronRight size={LIST_ICON_SIZE} color={colors.textMuted} />
              </Pressable>
            </GroupedList>
          </View>

          {/* Protections Status Links */}
          <View style={styles.section}>
            <Text variant="title" color={colors.ink} accessibilityRole="header">
              Protections
            </Text>
            <GroupedList>
              <Pressable
                onPress={() => navigation.navigate('BantayProtect')}
                feedbackType="highlight"
                accessibilityRole="button"
                accessibilityLabel="How Bantay protects you, A short guide to the checks Bantay uses."
                testID="bantay-protect-entry"
                style={groupedListStyles.row}
              >
                <View style={[groupedListStyles.disc, styles.headerDisc]}>
                  <Info size={LIST_ICON_SIZE} color={colors.primary} />
                </View>
                <View style={styles.rowText}>
                  <Text variant="bodyStrong" color={colors.ink}>
                    How Bantay protects you
                  </Text>
                  <Text variant="caption" color={colors.textSecondary}>
                    A short guide to the checks Bantay uses.
                  </Text>
                </View>
                <ChevronRight size={LIST_ICON_SIZE} color={colors.textMuted} />
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate('TwoStepSetup')}
                feedbackType="highlight"
                accessibilityRole="button"
                accessibilityLabel={`Two-step verification, ${twoStepSubtitle}`}
                style={groupedListStyles.row}
              >
                <View style={[groupedListStyles.disc, styles.headerDisc]}>
                  <ShieldCheck size={LIST_ICON_SIZE} color={colors.primary} />
                </View>
                <View style={styles.rowText}>
                  <Text variant="bodyStrong" color={colors.ink}>
                    Two-step verification
                  </Text>
                  <Text variant="caption" color={colors.textSecondary}>
                    {twoStepSubtitle}
                  </Text>
                </View>
                <ChevronRight size={LIST_ICON_SIZE} color={colors.textMuted} />
              </Pressable>

              <ListHairline />

              <Pressable
                onPress={() => navigation.goBack()}
                feedbackType="highlight"
                accessibilityRole="button"
                accessibilityLabel={`App lock, ${appLock.enabled ? 'On' : 'Off'}`}
                style={groupedListStyles.row}
              >
                <View style={[groupedListStyles.disc, styles.headerDisc]}>
                  <Lock size={LIST_ICON_SIZE} color={colors.primary} />
                </View>
                <View style={styles.rowText}>
                  <Text variant="bodyStrong" color={colors.ink}>
                    App lock
                  </Text>
                  <Text variant="caption" color={colors.textSecondary}>
                    {appLock.enabled
                      ? 'On · Lock after 2 minutes'
                      : 'Off · Manage in Profile'}
                  </Text>
                </View>
                <ChevronRight size={LIST_ICON_SIZE} color={colors.textMuted} />
              </Pressable>

              <ListHairline />

              <Pressable
                onPress={() => navigation.navigate('ChangePassword')}
                feedbackType="highlight"
                accessibilityRole="button"
                accessibilityLabel="Change password"
                style={groupedListStyles.row}
              >
                <View style={[groupedListStyles.disc, styles.headerDisc]}>
                  <KeyRound size={LIST_ICON_SIZE} color={colors.primary} />
                </View>
                <View style={styles.rowText}>
                  <Text variant="bodyStrong" color={colors.ink}>
                    Change password
                  </Text>
                  <Text variant="caption" color={colors.textSecondary}>
                    Update your sign-in password
                  </Text>
                </View>
                <ChevronRight size={LIST_ICON_SIZE} color={colors.textMuted} />
              </Pressable>
            </GroupedList>
          </View>
        </View>
      )}
      {confirmSheet}
    </FeatureScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
  },
  heroImage: {
    width: 120,
    height: 120,
  },
  heroText: {
    flex: 1,
    gap: spacing.xs,
  },
  askButton: {
    minHeight: 44,
    marginTop: spacing.xs,
  },
  section: {
    gap: spacing.md,
  },
  skeleton: {
    borderRadius: radius.md,
  },
  statusCard: {
    padding: spacing.lg,
    borderRadius: radius.md,
    gap: spacing.base,
  },
  limitCard: {
    padding: spacing.lg,
    borderRadius: radius.md,
    gap: spacing.base,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerDisc: {
    backgroundColor: colors.primaryTint,
  },
  lockedDisc: {
    backgroundColor: colors.tintRed,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  pendingLimitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  limitAmountRow: {
    paddingTop: spacing.xs,
  },
  barTrack: {
    height: BAR_HEIGHT,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSubtle,
    overflow: 'hidden',
  },
  barFill: {
    height: BAR_HEIGHT,
    borderRadius: radius.pill,
  },
  metrics: {
    gap: spacing.sm,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  editSection: {
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.tintRed,
  },
  offlineBanner: {
    padding: spacing.sm,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  errorText: {
    flex: 1,
  },
  editButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  halfBtn: {
    flex: 1,
  },
  rowText: {
    flex: 1,
  },
  timelineSection: {
    gap: spacing.sm,
  },
  sectionToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  chevronClosed: {
    transform: [{ rotate: '-90deg' }],
  },
  chevronOpen: {
    transform: [{ rotate: '0deg' }],
  },
  seeAllButton: {
    marginTop: spacing.xs,
  },
  reviewAllButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  askAvatar: {
    width: LIST_DISC_SIZE,
    height: LIST_DISC_SIZE,
    borderRadius: radius.pill,
  },
});
