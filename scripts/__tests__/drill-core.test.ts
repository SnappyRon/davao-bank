import {
  ALLOWED_TARGETS,
  DEMO_TARGETS,
  DEMO_WARNING_TEXT,
  TARGET_GUARD_MESSAGE,
  VERIFIED_AUTHENTICATOR_MESSAGE,
  DrillStep,
  demoConfirmMessage,
  demoOptInEnabled,
  errorCode,
  guardDemoFactors,
  guardDrillTarget,
  isDemoTarget,
  manilaTime,
  parseCommand,
  parseIntensity,
  parseSteps,
  redactDiagnostic,
  runDrillSteps,
  safeError,
  selectDrillSteps,
  statusLabel,
  transition,
} from '../lib/drill-core';
import { pageHtml } from '../lib/drill-page';

const [A, B] = ALLOWED_TARGETS;

describe('Bantay drill target guard', () => {
  it('accepts only the two literal test addresses', () => {
    expect(guardDrillTarget(A, A, B)).toEqual({ ok: true, target: A });
    expect(guardDrillTarget(B, A, B)).toEqual({ ok: true, target: B });
  });

  it.each([
    ['customer1@davaobank.ph', A, B],
    ['customer2@davaobank.ph', A, B],
    ['test-admin@davaobank.ph', A, B],
    ['billers@davaobank.ph', A, B],
    [A.toUpperCase(), A, B],
    ['', A, B],
    [undefined, A, B],
    [A, 'customer1@davaobank.ph', B],
    [A, A, 'customer2@davaobank.ph'],
  ])('refuses non-test or overridden target %#', (requested, resolvedA, resolvedB) => {
    expect(guardDrillTarget(requested, resolvedA, resolvedB)).toEqual({
      ok: false,
      reason: TARGET_GUARD_MESSAGE,
    });
  });
});

describe('Bantay drill opt-in demo targets', () => {
  const [demoA, demoB] = DEMO_TARGETS;

  it('enables demo targets only for the literal opt-in value', () => {
    expect(demoOptInEnabled('1')).toBe(true);
    expect(demoOptInEnabled('true')).toBe(false);
    expect(demoOptInEnabled(1)).toBe(false);
    expect(demoOptInEnabled(undefined)).toBe(false);
  });

  it('refuses demo targets without the opt-in, exactly as before', () => {
    for (const target of [demoA, demoB]) {
      expect(guardDrillTarget(target, A, B)).toEqual({
        ok: false,
        reason: TARGET_GUARD_MESSAGE,
      });
      expect(
        guardDrillTarget(target, A, B, { allowDemo: false, confirm: 'customer1' })
      ).toEqual({ ok: false, reason: TARGET_GUARD_MESSAGE });
    }
  });

  it('always refuses admin and other addresses, even with the opt-in and a confirm', () => {
    for (const target of [
      'test-admin@davaobank.ph',
      'admin@davaobank.ph',
      'billers@davaobank.ph',
      A.toUpperCase(),
      '',
      undefined,
    ]) {
      expect(
        guardDrillTarget(target, A, B, {
          allowDemo: true,
          confirm: 'customer1',
        })
      ).toEqual({ ok: false, reason: TARGET_GUARD_MESSAGE });
    }
  });

  it('still refuses overridden test addresses with the demo opt-in', () => {
    expect(
      guardDrillTarget(A, 'customer1@davaobank.ph', B, {
        allowDemo: true,
        confirm: 'customer1',
      })
    ).toEqual({ ok: false, reason: TARGET_GUARD_MESSAGE });
    expect(
      guardDrillTarget(A, A, 'customer2@davaobank.ph', {
        allowDemo: true,
        confirm: 'customer1',
      })
    ).toEqual({ ok: false, reason: TARGET_GUARD_MESSAGE });
  });

  it('accepts demo targets only with the matching typed local part', () => {
    expect(
      guardDrillTarget(demoA, A, B, { allowDemo: true, confirm: 'customer1' })
    ).toEqual({ ok: true, target: demoA });
    expect(
      guardDrillTarget(demoB, A, B, { allowDemo: true, confirm: ' customer2 ' })
    ).toEqual({ ok: true, target: demoB });
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['other account local part', 'customer2'],
    ['full email', demoA],
    ['non-string', 1234],
  ])('refuses demo confirmation: %s', (_label, confirm) => {
    expect(guardDrillTarget(demoA, A, B, { allowDemo: true, confirm })).toEqual({
      ok: false,
      reason: demoConfirmMessage(demoA),
    });
  });

  it('needs no confirmation for dedicated test targets', () => {
    expect(guardDrillTarget(A, A, B, { allowDemo: true, confirm: undefined })).toEqual({
      ok: true,
      target: A,
    });
    expect(isDemoTarget(A)).toBe(false);
    expect(isDemoTarget(demoA)).toBe(true);
  });

  it('refuses a demo account with a real verified authenticator', () => {
    expect(guardDemoFactors([])).toEqual({ ok: true, value: true });
    expect(guardDemoFactors([{ status: 'unverified', factor_type: 'totp' }])).toEqual({
      ok: true,
      value: true,
    });
    expect(guardDemoFactors([{ status: 'verified', factor_type: 'totp' }])).toEqual({
      ok: false,
      reason: VERIFIED_AUTHENTICATOR_MESSAGE,
    });
    expect(guardDemoFactors([{ status: 'verified' }])).toEqual({
      ok: false,
      reason: VERIFIED_AUTHENTICATOR_MESSAGE,
    });
  });

  it('renders the red warning and confirmation only when opted in', () => {
    const enabled = pageHtml({ demoEnabled: true });
    const disabled = pageHtml({ demoEnabled: false });
    expect(enabled).toContain(DEMO_WARNING_TEXT);
    expect(enabled).toContain('class="warning"');
    expect(enabled).toContain('id="demo-confirm"');
    expect(enabled).toContain('value="customer1@davaobank.ph"');
    expect(disabled).not.toContain(DEMO_WARNING_TEXT);
    expect(disabled).not.toContain('id="demo-confirm"');
    expect(disabled).not.toContain('value="customer1@davaobank.ph"');
    expect(enabled).toContain('demoConfirm.value.trim() === demoLocal(targetEl.value)');
  });
});

describe('Bantay drill input and state validation', () => {
  it('parses steps, intensity and commands inside fixed allow-lists', () => {
    expect(parseSteps(undefined)).toEqual({ ok: true, value: [1, 2, 3, 4, 5] });
    expect(parseSteps(['5', 2, 2])).toEqual({ ok: true, value: [2, 5] });
    expect(parseSteps([0, 6])).toEqual({
      ok: false,
      reason: 'Steps must be a subset of 1..5.',
    });
    expect(parseSteps([1, 'all'])).toEqual({
      ok: false,
      reason: 'Steps must be a subset of 1..5.',
    });
    expect(parseIntensity('minimal')).toEqual({ ok: true, value: 'minimal' });
    expect(parseIntensity('unlimited')).toEqual({
      ok: false,
      reason: 'Intensity must be Standard or Minimal.',
    });
    expect(parseCommand('stop')).toEqual({ ok: true, value: 'stop' });
    expect(parseCommand('delete-all')).toEqual({
      ok: false,
      reason: 'Unknown console command.',
    });
  });

  it('allows Start only when idle, stopped or not verified, and Stop/Reset from an active run', () => {
    expect(transition('idle', 'start')).toEqual({ ok: true, value: 'running' });
    expect(transition('stopped', 'start')).toEqual({ ok: true, value: 'running' });
    expect(transition('frozen', 'start').ok).toBe(false);
    expect(transition('running', 'pause')).toEqual({ ok: true, value: 'paused' });
    expect(transition('paused', 'resume')).toEqual({ ok: true, value: 'running' });
    expect(transition('paused', 'stop')).toEqual({ ok: true, value: 'stopped' });
    expect(transition('frozen', 'reset')).toEqual({ ok: true, value: 'resetting' });
    expect(statusLabel('running', 3)).toBe('Attacking step 3 of 5');
    expect(statusLabel('frozen')).toBe('Frozen by Bantay');
    expect(statusLabel('paused')).toBe('Paused');
    expect(statusLabel('stopped')).toBe('Stopped');
    expect(statusLabel('idle')).toBe('Idle');
    expect(statusLabel('resetting')).toBe('Resetting');
    expect(statusLabel('not verified')).toBe('Not verified');
    expect(manilaTime(new Date('2026-11-26T05:00:00Z'))).toContain('PM');
  });

  it('never returns raw backend text in safe errors', () => {
    expect(safeError(new Error('permission denied for table security_cases'))).toBe(
      'Permission denied.'
    );
    expect(safeError('SECRET=abc123 Stack trace at /srv/key')).toBe(
      'Request failed. Details withheld.'
    );
    expect(safeError('NOT VERIFIED — deployment absent')).toBe(
      'NOT VERIFIED — deployment absent.'
    );
    expect(safeError(new Error('Step timed out after 45 seconds'))).toBe(
      'Step timed out. No further action taken.'
    );
  });

  it('derives only safe short error codes and redacts terminal diagnostics', () => {
    expect(errorCode({ status: 401, name: 'FunctionsHttpError' })).toBe(
      '401 unauthorized'
    );
    expect(errorCode({ code: '42501', message: 'permission denied for table x' })).toBe(
      '42501 permission denied'
    );
    expect(errorCode({ name: 'FunctionsFetchError', message: 'fetch failed' })).toBe(
      'fetch failed'
    );
    expect(errorCode(new Error('secret token abc'))).toBeNull();
    expect(
      redactDiagnostic(
        '{"error":"bad key=SUPERSECRET token=eyJabc.def.ghi for test-customer-a@davaobank.ph"}'
      )
    ).not.toContain('SUPERSECRET');
    expect(redactDiagnostic('email=test-customer-a@davaobank.ph')).toContain('[email]');
    expect(redactDiagnostic('Authorization: Bearer abc.def.ghi')).not.toContain(
      'abc.def.ghi'
    );
  });
});

describe('Bantay drill step runner', () => {
  const makeStep = (
    id: number,
    run: jest.Mock<Promise<{ status: 'attempted'; detail: string }>, []>,
    requests = 1
  ): DrillStep => ({ id, name: `Step ${id}`, requests, run });

  const control = (overrides: Record<string, unknown> = {}) => {
    const abortController = new AbortController();
    return {
      signal: abortController.signal,
      abortController,
      isStopped: () => false,
      maxTotalRequests: 25,
      maxRequestsPerStep: 10,
      now: () => '1:00:00 PM',
      ...overrides,
    };
  };

  it('uses only server-parsed step ids, in fixed numeric order', async () => {
    const unused = jest.fn(async () => ({
      status: 'attempted' as const,
      detail: 'unused',
    }));
    const steps = [makeStep(5, unused), makeStep(1, unused), makeStep(3, unused)];
    const selected = selectDrillSteps(steps, [5, 3]);
    expect(selected.map((step) => step.id)).toEqual([3, 5]);

    const ran = jest.fn(async () => ({ status: 'attempted' as const, detail: 'ok' }));
    const summary = await runDrillSteps(
      selectDrillSteps(
        [
          makeStep(
            1,
            jest.fn(async () => ({ status: 'attempted', detail: 'step 1' }))
          ),
          makeStep(3, ran),
        ],
        [3]
      ),
      control()
    );
    expect(ran).toHaveBeenCalledTimes(1);
    expect(summary.results.map((row) => row.id)).toEqual([3]);
  });

  it('runs steps sequentially in fixed numeric order', async () => {
    const order: string[] = [];
    const steps = [
      makeStep(
        2,
        jest.fn(async () => {
          order.push('2-end');
          return { status: 'attempted', detail: 'ok' };
        })
      ),
      makeStep(
        1,
        jest.fn(async () => {
          order.push('1-end');
          return { status: 'attempted', detail: 'ok' };
        })
      ),
    ];
    const outcomes = await runDrillSteps(steps, {
      ...control(),
      onStepStart: (step) => order.push(`${step.id}-start`),
    });
    expect(order).toEqual(['1-start', '1-end', '2-start', '2-end']);
    expect(outcomes.status).toBe('completed');
    expect(outcomes.results.map((row) => row.id)).toEqual([1, 2]);
  });

  it('waits while paused and honours Resume before the next step', async () => {
    let paused = true;
    let release: () => void = () => {};
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    const second = jest.fn(async () => ({
      status: 'attempted' as const,
      detail: 'second',
    }));
    const runs = runDrillSteps(
      [
        makeStep(
          1,
          jest.fn(async () => ({ status: 'attempted', detail: 'first' }))
        ),
        makeStep(2, second),
      ],
      {
        ...control({ isPaused: () => paused, waitForResume: () => waiting }),
      }
    );
    await Promise.resolve();
    expect(second).not.toHaveBeenCalled();
    paused = false;
    release();
    const summary = await runs;
    expect(second).toHaveBeenCalledTimes(1);
    expect(summary.status).toBe('completed');
  });

  it('stops on AbortController and runs no further step or request', async () => {
    const abortController = new AbortController();
    const second = jest.fn(async () => ({
      status: 'attempted' as const,
      detail: 'never',
    }));
    const summary = await runDrillSteps(
      [
        makeStep(
          1,
          jest.fn(async () => {
            abortController.abort();
            return { status: 'attempted', detail: 'first' };
          })
        ),
        makeStep(2, second),
      ],
      control({ signal: abortController.signal })
    );
    expect(second).not.toHaveBeenCalled();
    expect(summary.status).toBe('stopped');
    expect(summary.results).toHaveLength(1);
  });

  it('refuses to exceed per-step or total request caps', async () => {
    const perStep = await runDrillSteps(
      [
        makeStep(
          1,
          jest.fn(async () => ({ status: 'attempted', detail: 'no' })),
          11
        ),
      ],
      control({ maxRequestsPerStep: 10 })
    );
    expect(perStep.status).toBe('cap-exceeded');
    expect(perStep.requests).toBe(0);

    const total = await runDrillSteps(
      [
        makeStep(
          1,
          jest.fn(async () => ({ status: 'attempted', detail: 'yes' })),
          20
        ),
        makeStep(
          2,
          jest.fn(async () => ({ status: 'attempted', detail: 'no' })),
          6
        ),
      ],
      control({ maxTotalRequests: 25, maxRequestsPerStep: 25 })
    );
    expect(total.status).toBe('cap-exceeded');
    expect(total.requests).toBe(20);
  });

  it('records a safe error with its code and continues to the next step', async () => {
    const later = jest.fn(async () => ({
      status: 'attempted' as const,
      detail: 'still ran',
    }));
    const summary = await runDrillSteps(
      [
        makeStep(
          1,
          jest.fn(async () => {
            throw {
              status: 401,
              name: 'FunctionsHttpError',
              message: 'Edge Function returned a non-2xx status code',
            };
          })
        ),
        makeStep(2, later),
      ],
      control()
    );
    expect(later).toHaveBeenCalledTimes(1);
    expect(summary.status).toBe('error');
    expect(summary.results[0].detail).toBe('Request failed. Details withheld.');
    expect(summary.results[0].code).toBe('401 unauthorized');
    expect(summary.results[1].status).toBe('attempted');
  });

  it('gives each step a pause gate that is checked before every request', async () => {
    let paused = false;
    const waitForResume = jest.fn(async () => {});
    const step: DrillStep = {
      id: 1,
      name: 'Step 1',
      requests: 2,
      run: async ({ waitIfPaused }) => {
        paused = true;
        await waitIfPaused();
        await waitIfPaused();
        return { status: 'attempted', detail: 'ok' };
      },
    };
    const summary = await runDrillSteps(
      [step],
      control({ isPaused: () => paused, waitForResume })
    );
    expect(summary.status).toBe('completed');
    expect(waitForResume).toHaveBeenCalledTimes(2);
  });

  it('ends a step at its time budget and still starts the next step', async () => {
    const later = jest.fn(async () => ({
      status: 'attempted' as const,
      detail: 'still ran',
    }));
    const summary = await runDrillSteps(
      [
        {
          id: 1,
          name: 'Slow step',
          requests: 1,
          run: () =>
            new Promise<{ status: 'attempted'; detail: string }>((resolve) =>
              setTimeout(() => resolve({ status: 'attempted', detail: 'late' }), 80)
            ),
        },
        makeStep(2, later),
      ],
      control({ maxStepMs: 5 })
    );
    expect(later).toHaveBeenCalledTimes(1);
    expect(summary.status).toBe('error');
    expect(summary.results[0].detail).toBe('Step timed out. No further action taken.');
    expect(summary.results[1].status).toBe('attempted');
  });
});
