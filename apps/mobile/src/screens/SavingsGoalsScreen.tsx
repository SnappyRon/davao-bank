import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, RefreshControl } from 'react-native';
import { Archive, ChevronRight, Pencil, Trash2 } from 'lucide-react-native';
import {
  colors,
  radius,
  spacing,
  addMonthsIso,
  getManilaTodayIso,
  phpToCentavos,
  fetchMySavingsGoals,
  createSavingsGoal,
  updateSavingsGoal,
  archiveSavingsGoal,
  deleteSavingsGoal,
  validateSavingsGoalDraft,
  toSavingsGoalErrorMessage,
  computeSavingsProjectionLocal,
  type SavingsGoal,
} from '@davao-bank/shared';
import { supabase } from '../lib/supabase';
import { reportNetworkResult } from '../lib/networkStatus';
import { useSettings } from '../context/SettingsContext';
import { MASCOT_EMPTY, MASCOT_ERROR } from '../assets/illustrations';
import { useConfirmSheet } from '../hooks/useConfirmSheet';
import {
  AmountText,
  Button,
  Card,
  DatePickerSheet,
  EmptyState,
  FeatureScreen,
  Pressable,
  Sheet,
  Skeleton,
  Text,
  TextField,
  useToast,
} from '../components';

const SKELETON_COUNT = 3;
const SKELETON_HEIGHT = 120;

function formatMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const [whole, ...decimals] = cleaned.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimals.length > 0 ? `${grouped}.${decimals.join('').slice(0, 2)}` : grouped;
}

function formatDisplayDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Goals have no deposits yet, so the server's current-balance progress stays
 * at zero. Show the progress the monthly plan is projected to reach instead,
 * and say plainly when there is no plan at all.
 */
export function plannedGoalProgress(
  goal: SavingsGoal
): { percent: number; label: string } | null {
  const target = goal.target_amount_cents;
  if (target <= 0) return null;
  if (goal.monthly_deposit_cents > 0) {
    const percent = Math.max(
      0,
      Math.min(100, (goal.projected_amount_cents / target) * 100)
    );
    return { percent, label: `Planned progress: ${percent.toFixed(0)}% of target` };
  }
  if (goal.current_amount_cents > 0) {
    const percent = Math.max(
      0,
      Math.min(100, (goal.current_amount_cents / target) * 100)
    );
    return { percent, label: `Saved so far: ${percent.toFixed(0)}% of target` };
  }
  return null;
}

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  // Keep the visible wording and the spoken wording in sync. "%" is written
  // out so screen readers announce the value instead of saying "percent sign".
  const spokenLabel = label.replace(/%/g, ' percent');
  return (
    <View
      testID="goal-progress"
      style={styles.progressTrack}
      accessibilityRole="progressbar"
      accessibilityLabel={spokenLabel}
      accessibilityValue={{ min: 0, max: 100, now: clamped }}
    >
      <View style={[styles.progressFill, { width: `${clamped}%` }]} />
    </View>
  );
}

type FormState = {
  name: string;
  targetText: string;
  targetDate: string;
  monthlyText: string;
};

const emptyForm: FormState = {
  name: '',
  targetText: '',
  targetDate: '',
  monthlyText: '',
};

export function SavingsGoalsScreen() {
  const toast = useToast();
  const { hideBalance } = useSettings();
  const { showConfirmation, confirmSheet } = useConfirmSheet();
  const todayIso = useMemo(() => getManilaTodayIso(), []);

  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [detailGoal, setDetailGoal] = useState<SavingsGoal | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadGoals = useCallback(async (isPull = false) => {
    if (mountedRef.current) {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setLoadError(null);
    }
    try {
      const { data, error } = await fetchMySavingsGoals(supabase, 'active');
      reportNetworkResult(error);
      if (!mountedRef.current) return;
      if (error || !data) {
        setLoadError(toSavingsGoalErrorMessage(error, 'load'));
        setGoals([]);
      } else {
        setGoals(data);
        setLoadError(null);
      }
    } catch (err) {
      reportNetworkResult(err);
      if (mountedRef.current) {
        setLoadError(toSavingsGoalErrorMessage(err, 'load'));
        setGoals([]);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadGoals();
  }, [loadGoals]);

  const startCreate = () => {
    setEditingGoal(null);
    setFormOpen(true);
    setForm(emptyForm);
    setFieldErrors({});
    setActionError(null);
    setDatePickerOpen(false);
    setDetailGoal(null);
  };

  const startEdit = (g: SavingsGoal) => {
    setEditingGoal(g);
    setFormOpen(true);
    setForm({
      name: g.name,
      targetText: (g.target_amount_cents / 100)
        .toFixed(2)
        .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
        .replace(/\.00$/, '')
        .replace(/(\.\d)0$/, '$1'),
      targetDate: g.target_date,
      monthlyText:
        g.monthly_deposit_cents > 0
          ? (g.monthly_deposit_cents / 100)
              .toFixed(2)
              .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
              .replace(/\.00$/, '')
              .replace(/(\.\d)0$/, '$1')
          : '',
    });
    setFieldErrors({});
    setActionError(null);
    setDatePickerOpen(false);
    setDetailGoal(null);
  };

  const cancelForm = () => {
    setEditingGoal(null);
    setFormOpen(false);
    setForm(emptyForm);
    setFieldErrors({});
    setActionError(null);
    setDatePickerOpen(false);
  };

  const liveProjection = useMemo(() => {
    const targetCents = phpToCentavos(form.targetText);
    const monthlyCents = phpToCentavos(form.monthlyText);
    if (!form.targetDate || targetCents <= 0) return null;
    try {
      return computeSavingsProjectionLocal({
        currentCents: 0,
        targetAmountCents: targetCents,
        targetDate: form.targetDate,
        monthlyDepositCents: monthlyCents,
      });
    } catch {
      return null;
    }
  }, [form.targetText, form.targetDate, form.monthlyText]);

  const handleSave = async () => {
    const draft = {
      name: form.name,
      targetAmountCents: phpToCentavos(form.targetText),
      targetDate: form.targetDate.trim(),
      monthlyDepositCents: phpToCentavos(form.monthlyText),
      isEdit: !!editingGoal,
      originalTargetDate: editingGoal?.target_date,
    };
    const errs = validateSavingsGoalDraft(draft);
    setFieldErrors(errs as Record<string, string>);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    setActionError(null);
    try {
      if (editingGoal) {
        const { data, error } = await updateSavingsGoal(supabase, {
          id: editingGoal.id,
          name: draft.name.trim(),
          targetAmountCents: draft.targetAmountCents,
          targetDate: draft.targetDate,
          monthlyDepositCents: draft.monthlyDepositCents,
        });
        reportNetworkResult(error);
        if (error || !data) {
          const msg = toSavingsGoalErrorMessage(error, 'action');
          setActionError(msg);
          toast.show(msg, 'error');
        } else {
          toast.show('Savings goal updated.');
          cancelForm();
          await loadGoals();
        }
      } else {
        const { data, error } = await createSavingsGoal(supabase, {
          name: draft.name.trim(),
          targetAmountCents: draft.targetAmountCents,
          targetDate: draft.targetDate,
          monthlyDepositCents: draft.monthlyDepositCents,
        });
        reportNetworkResult(error);
        if (error || !data) {
          const msg = toSavingsGoalErrorMessage(error, 'action');
          setActionError(msg);
          toast.show(msg, 'error');
        } else {
          toast.show('Savings goal created.');
          cancelForm();
          await loadGoals();
        }
      }
    } catch (err) {
      reportNetworkResult(err);
      const msg = toSavingsGoalErrorMessage(err, 'action');
      setActionError(msg);
      toast.show(msg, 'error');
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const handleArchive = (g: SavingsGoal) => {
    showConfirmation({
      title: 'Archive savings goal?',
      message: `Archive "${g.name}"? Archived goals are hidden from this list and there is no restore view yet.`,
      confirmLabel: 'Archive goal',
      cancelLabel: 'Keep goal',
      destructive: true,
      onConfirm: async () => {
        setDeletingId(g.id);
        setActionError(null);
        try {
          const { error } = await archiveSavingsGoal(supabase, g.id);
          reportNetworkResult(error);
          if (error) {
            const msg = toSavingsGoalErrorMessage(error, 'action');
            setActionError(msg);
            toast.show(msg, 'error');
          } else {
            toast.show('Savings goal archived.');
            await loadGoals();
          }
        } catch (err) {
          reportNetworkResult(err);
          const msg = toSavingsGoalErrorMessage(err, 'action');
          setActionError(msg);
          toast.show(msg, 'error');
        } finally {
          if (mountedRef.current) setDeletingId(null);
        }
      },
    });
  };

  const handleDelete = (g: SavingsGoal) => {
    showConfirmation({
      title: 'Delete savings goal?',
      message: `Permanently delete "${g.name}"? This cannot be undone.`,
      confirmLabel: 'Delete goal',
      cancelLabel: 'Cancel',
      destructive: true,
      onConfirm: async () => {
        setDeletingId(g.id);
        setActionError(null);
        try {
          const { error } = await deleteSavingsGoal(supabase, g.id);
          reportNetworkResult(error);
          if (error) {
            const msg = toSavingsGoalErrorMessage(error, 'action');
            setActionError(msg);
            toast.show(msg, 'error');
          } else {
            toast.show('Savings goal deleted.');
            await loadGoals();
          }
        } catch (err) {
          reportNetworkResult(err);
          const msg = toSavingsGoalErrorMessage(err, 'action');
          setActionError(msg);
          toast.show(msg, 'error');
        } finally {
          if (mountedRef.current) setDeletingId(null);
        }
      },
    });
  };

  const isFormOpen = formOpen || editingGoal !== null;

  const footer = !isFormOpen ? (
    <Button title="Add savings goal" onPress={startCreate} />
  ) : (
    <View style={styles.formFooter}>
      <Button
        title="Cancel"
        variant="secondary"
        style={styles.footerButton}
        onPress={cancelForm}
        disabled={saving}
      />
      <Button
        title={saving ? 'Saving…' : editingGoal ? 'Save changes' : 'Create goal'}
        style={styles.footerButton}
        onPress={handleSave}
        disabled={saving}
        loading={saving}
      />
    </View>
  );

  const minDateIso =
    editingGoal && editingGoal.target_date < todayIso
      ? editingGoal.target_date
      : todayIso;
  const targetDateTriggerLabel = form.targetDate
    ? `Target date: ${formatDisplayDate(form.targetDate)}`
    : 'Choose target date';
  const targetDateAccessibilityLabel = fieldErrors.targetDate
    ? `${targetDateTriggerLabel}. Error: ${fieldErrors.targetDate}`
    : targetDateTriggerLabel;

  return (
    <FeatureScreen
      title="Savings goals"
      isDirty={isFormOpen && !saving}
      isProcessing={saving || deletingId !== null}
      footer={footer}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadGoals(true)}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.container}>
        <Text variant="caption" color={colors.textSecondary} maxFontSizeMultiplier={1.4}>
          Plan target amounts and projected completion dates. These are planning
          projections only; no funds are reserved or moved.
        </Text>

        {actionError ? (
          <View style={styles.errorBox}>
            <Text variant="caption" color={colors.redText} accessibilityRole="alert">
              {actionError}
            </Text>
          </View>
        ) : null}

        {isFormOpen ? (
          <Card style={styles.formCard}>
            <Text variant="title" color={colors.ink} maxFontSizeMultiplier={1.4}>
              {editingGoal ? 'Edit savings goal' : 'New savings goal'}
            </Text>

            <TextField
              label="Goal name"
              value={form.name}
              onChangeText={(t) => setForm((f) => ({ ...f, name: t }))}
              placeholder="e.g. Emergency fund"
              maxLength={60}
              error={fieldErrors.name}
              maxFontSizeMultiplier={1.4}
            />

            <TextField
              label="Target amount"
              value={form.targetText}
              onChangeText={(t) =>
                setForm((f) => ({ ...f, targetText: formatMoneyInput(t) }))
              }
              placeholder="e.g. 50,000"
              keyboardType="decimal-pad"
              error={fieldErrors.targetAmount}
              helperText="Amount in pesos"
              maxFontSizeMultiplier={1.4}
            />

            <View style={styles.dateField}>
              <Text variant="label" color={colors.ink} maxFontSizeMultiplier={1.4}>
                Target date
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={targetDateAccessibilityLabel}
                accessibilityHint="Opens a calendar"
                onPress={() => setDatePickerOpen(true)}
                style={styles.dateButton}
              >
                <Text variant="body" color={colors.ink} maxFontSizeMultiplier={1.4}>
                  {form.targetDate ? formatDisplayDate(form.targetDate) : 'Choose a date'}
                </Text>
                <ChevronRight size={20} color={colors.textSecondary} />
              </Pressable>
              {fieldErrors.targetDate ? (
                <Text
                  variant="caption"
                  color={colors.redText}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                >
                  {fieldErrors.targetDate}
                </Text>
              ) : null}
            </View>

            <TextField
              label="Planned monthly deposit (optional)"
              value={form.monthlyText}
              onChangeText={(t) =>
                setForm((f) => ({ ...f, monthlyText: formatMoneyInput(t) }))
              }
              placeholder="e.g. 5,000"
              keyboardType="decimal-pad"
              error={fieldErrors.monthlyDeposit}
              helperText="Leave blank if there is no monthly plan"
              maxFontSizeMultiplier={1.4}
            />

            {liveProjection ? (
              <View style={styles.projectionBox}>
                <Text variant="label" color={colors.ink} maxFontSizeMultiplier={1.4}>
                  Projected result (preview)
                </Text>
                <View style={styles.metricRow}>
                  <Text variant="body" color={colors.textSecondary}>
                    Projected balance
                  </Text>
                  <AmountText
                    amountCentavos={liveProjection.projected_amount_cents}
                    variant="bodyStrong"
                    hidden={hideBalance}
                  />
                </View>
                <Text variant="body" color={colors.textSecondary}>
                  Projected finish:{' '}
                  {liveProjection.projected_completion_date
                    ? formatDisplayDate(liveProjection.projected_completion_date)
                    : 'Not reachable with current plan'}
                </Text>
              </View>
            ) : null}
          </Card>
        ) : null}

        {loading && !refreshing ? (
          <View style={styles.skeletonList} accessibilityLabel="Loading savings goals">
            {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
              <Skeleton
                key={i}
                width="100%"
                height={SKELETON_HEIGHT}
                borderRadius={radius.md}
              />
            ))}
          </View>
        ) : loadError ? (
          <EmptyState
            title="Savings goals unavailable"
            description={loadError}
            descriptionAccessibilityRole="alert"
            illustration={MASCOT_ERROR}
            actionTitle="Try again"
            onAction={() => void loadGoals()}
            scrollable={false}
          />
        ) : goals.length === 0 && !isFormOpen ? (
          <EmptyState
            title="No savings goals yet"
            description="Create a goal to track your target amount, monthly plan, and projected finish date."
            illustration={MASCOT_EMPTY}
            scrollable={false}
          />
        ) : goals.length > 0 && !isFormOpen ? (
          <View style={styles.list}>
            {goals.map((g) => {
              const progress = plannedGoalProgress(g);
              return (
                <Card key={g.id} style={styles.goalCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`View details for ${g.name}`}
                    feedbackType="highlight"
                    onPress={() => setDetailGoal(g)}
                    style={styles.goalHeader}
                  >
                    <Text
                      variant="title"
                      color={colors.ink}
                      maxFontSizeMultiplier={1.4}
                      style={styles.goalName}
                    >
                      {g.name}
                    </Text>
                    <AmountText
                      amountCentavos={g.target_amount_cents}
                      variant="bodyStrong"
                      hidden={hideBalance}
                    />
                    <ChevronRight size={20} color={colors.textSecondary} />
                  </Pressable>
                  <Text variant="caption" color={colors.textSecondary}>
                    Target date: {formatDisplayDate(g.target_date)}
                  </Text>
                  {g.monthly_deposit_cents > 0 ? (
                    <View style={styles.metricRow}>
                      <Text variant="caption" color={colors.textSecondary}>
                        Planned monthly
                      </Text>
                      <AmountText
                        amountCentavos={g.monthly_deposit_cents}
                        variant="caption"
                        hidden={hideBalance}
                      />
                    </View>
                  ) : (
                    <Text variant="caption" color={colors.textSecondary}>
                      No monthly plan
                    </Text>
                  )}
                  {progress ? (
                    <>
                      <ProgressBar percent={progress.percent} label={progress.label} />
                      <Text
                        variant="caption"
                        color={colors.textSecondary}
                        maxFontSizeMultiplier={1.4}
                      >
                        {progress.label}
                      </Text>
                    </>
                  ) : null}
                  <Text variant="caption" color={colors.textSecondary}>
                    Projected finish:{' '}
                    {g.projected_completion_date
                      ? formatDisplayDate(g.projected_completion_date)
                      : 'Not reachable with current plan'}
                  </Text>
                  <View style={styles.goalActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit goal ${g.name}`}
                      feedbackType="highlight"
                      onPress={() => startEdit(g)}
                      style={[styles.action, styles.actionNeutral]}
                    >
                      <Pencil size={18} color={colors.ink} />
                      <Text variant="caption" color={colors.ink}>
                        Edit
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Archive goal ${g.name}`}
                      feedbackType="highlight"
                      onPress={() => handleArchive(g)}
                      style={styles.action}
                    >
                      <Archive size={18} color={colors.ink} />
                      <Text variant="caption" color={colors.ink}>
                        Archive
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete goal ${g.name}`}
                      feedbackType="highlight"
                      onPress={() => handleDelete(g)}
                      style={styles.action}
                    >
                      <Trash2 size={18} color={colors.redText} />
                      <Text variant="caption" color={colors.redText}>
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                </Card>
              );
            })}
          </View>
        ) : null}
      </View>

      <DatePickerSheet
        visible={datePickerOpen}
        value={form.targetDate}
        minDateIso={minDateIso}
        maxDateIso={addMonthsIso(todayIso, 360)}
        todayIso={todayIso}
        onSelect={(iso) => setForm((f) => ({ ...f, targetDate: iso }))}
        onClose={() => setDatePickerOpen(false)}
      />

      <Sheet
        visible={detailGoal !== null}
        onClose={() => setDetailGoal(null)}
        title="Goal details"
      >
        {detailGoal ? (
          <View style={styles.detailContainer}>
            <Text variant="title" color={colors.ink} maxFontSizeMultiplier={1.4}>
              {detailGoal.name}
            </Text>
            <View style={styles.metricRow}>
              <Text variant="body" color={colors.textSecondary}>
                Target amount
              </Text>
              <AmountText
                amountCentavos={detailGoal.target_amount_cents}
                variant="bodyStrong"
                hidden={hideBalance}
              />
            </View>
            <Text variant="caption" color={colors.textSecondary}>
              Target date: {formatDisplayDate(detailGoal.target_date)}
            </Text>
            {detailGoal.monthly_deposit_cents > 0 ? (
              <View style={styles.metricRow}>
                <Text variant="caption" color={colors.textSecondary}>
                  Planned monthly
                </Text>
                <AmountText
                  amountCentavos={detailGoal.monthly_deposit_cents}
                  variant="caption"
                  hidden={hideBalance}
                />
              </View>
            ) : (
              <Text variant="caption" color={colors.textSecondary}>
                No monthly plan
              </Text>
            )}
            <Text variant="caption" color={colors.textSecondary}>
              Status: {detailGoal.on_track ? 'On track' : 'Behind plan'}
            </Text>
            <Text
              variant="label"
              color={colors.ink}
              accessibilityRole="header"
              maxFontSizeMultiplier={1.4}
            >
              Monthly schedule
            </Text>
            {detailGoal.projection.schedule.length === 0 ? (
              <Text variant="caption" color={colors.textSecondary}>
                No monthly plan to show.
              </Text>
            ) : (
              detailGoal.projection.schedule.map((row) => (
                <View key={row.month_index} style={styles.scheduleRow}>
                  <Text
                    variant="caption"
                    color={colors.textSecondary}
                    maxFontSizeMultiplier={1.4}
                  >
                    Month {row.month_index} · {formatDisplayDate(row.date)}
                  </Text>
                  <AmountText
                    amountCentavos={row.projected_balance_cents}
                    variant="caption"
                    hidden={hideBalance}
                  />
                </View>
              ))
            )}
            {detailGoal.projection.schedule.length >= 120 ? (
              <Text variant="caption" color={colors.textMuted}>
                Showing the first 120 months.
              </Text>
            ) : null}
          </View>
        ) : null}
      </Sheet>
      {confirmSheet}
    </FeatureScreen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  errorBox: {
    backgroundColor: colors.tintRed,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  skeletonList: { gap: spacing.md },
  formCard: { gap: spacing.md, padding: spacing.base },
  dateField: { gap: spacing.xs },
  dateButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
  },
  projectionBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  formFooter: { flexDirection: 'row', gap: spacing.sm },
  footerButton: { flex: 1, width: 'auto', paddingHorizontal: spacing.md },
  list: { gap: spacing.md },
  goalCard: { gap: spacing.sm, padding: spacing.base },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  goalName: { flex: 1, minWidth: 160 },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  progressTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  goalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  action: {
    flex: 1,
    minWidth: 88,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
  },
  actionNeutral: { backgroundColor: colors.surfaceSubtle },
  detailContainer: { gap: spacing.sm, paddingBottom: spacing.base },
  scheduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
});
