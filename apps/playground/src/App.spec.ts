import { fireEvent, render, waitFor } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';
import App from './App.vue';

describe('App.vue (Sidekick Playground)', () => {
  it('registers app + view tools on Task Board and unregisters view tools on Analytics switch', async () => {
    const { getByRole, getByTestId, queryByTestId } = render(App);

    const activeToolsEl = getByTestId('active-tools-list');
    expect(activeToolsEl.textContent).toContain('navigateToView');
    expect(activeToolsEl.textContent).toContain('filterTasks');
    expect(activeToolsEl.textContent).toContain('createTask');
    expect(getByTestId('task-board-view')).toBeTruthy();

    await fireEvent.click(getByRole('button', { name: 'Analytics' }));

    await waitFor(() => {
      expect(queryByTestId('task-board-view')).toBeNull();
      expect(getByTestId('analytics-view')).toBeTruthy();
      const updatedToolsText = getByTestId('active-tools-list').textContent ?? '';
      expect(updatedToolsText).toContain('navigateToView');
      expect(updatedToolsText).not.toContain('filterTasks');
      expect(updatedToolsText).not.toContain('createTask');
    });
  });

  it('executes Short Command "filter done", updates task list, and renders A2UI v1.0 MetricCard', async () => {
    const { getAllByTestId, getByLabelText, getByTestId } = render(App);

    expect(getAllByTestId('task-item')).toHaveLength(4);

    const commandInput = getByLabelText('Short command');
    await fireEvent.update(commandInput, 'filter done');
    await fireEvent.submit(getByTestId('command-form'));

    await waitFor(() => {
      expect(getAllByTestId('task-item')).toHaveLength(2);
      const metricCard = getByTestId('metric-card');
      expect(metricCard.textContent).toContain('Visible Tasks');
      expect(metricCard.textContent).toContain('2');
      expect(getByTestId('info-banner').textContent).toContain('Task Filter Applied');
    });
  });

  it('renders confirm approval card for "archive", executes POST /action, and shows invalidation banner', async () => {
    const { getAllByTestId, getByLabelText, getByRole, getByTestId } = render(App);

    const commandInput = getByLabelText('Short command');
    await fireEvent.update(commandInput, 'archive');
    await fireEvent.submit(getByTestId('command-form'));

    await waitFor(() => {
      const card = getByTestId('approval-card');
      expect(card.getAttribute('data-tier')).toBe('confirm');
      expect(card.textContent).toContain('Archive completed tasks');
    });

    await fireEvent.click(getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      const banner = getByTestId('invalidation-banner');
      expect(banner.textContent).toContain('tasks:list');
      expect(getAllByTestId('task-item')).toHaveLength(2);
      expect(getByTestId('approval-card').getAttribute('data-status')).toBe('completed');
    });
  });

  it('enforces explicit confirmation phrase RESET before restoring workspace', async () => {
    const { getAllByTestId, getByLabelText, getByRole, getByTestId } = render(App);

    const commandInput = getByLabelText('Short command');
    await fireEvent.update(commandInput, 'archive');
    await fireEvent.submit(getByTestId('command-form'));

    await waitFor(() => {
      expect(getByRole('button', { name: 'Confirm' })).toBeTruthy();
    });
    await fireEvent.click(getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(getAllByTestId('task-item')).toHaveLength(2);
    });

    await fireEvent.update(commandInput, 'reset');
    await fireEvent.submit(getByTestId('command-form'));

    await waitFor(() => {
      const cards = getAllByTestId('approval-card');
      const resetCard = cards.find((el) => el.getAttribute('data-tier') === 'explicit');
      expect(resetCard).toBeTruthy();
    });

    const phraseInput = getByLabelText('Confirmation phrase');
    await fireEvent.update(phraseInput, 'RESET');
    await fireEvent.click(getByRole('button', { name: 'Confirm Reset' }));

    await waitFor(() => {
      expect(getAllByTestId('task-item')).toHaveLength(4);
    });
  });

  it('toggles Ross/Sharon TTS voices, streams reply, and handles Barge-In', async () => {
    const { getByRole, getByTestId } = render(App);

    await fireEvent.click(getByRole('button', { name: 'Voice Mode' }));
    const panel = getByTestId('voice-panel');
    expect(panel.textContent).toContain('flux-ross-en');

    await fireEvent.click(getByRole('button', { name: 'Sharon (AU Female)' }));
    expect(panel.textContent).toContain('flux-sharon-en');

    await fireEvent.click(getByRole('button', { name: 'Stream TTS Reply' }));
    await waitFor(() => {
      expect(getByTestId('tts-preview').textContent).toContain('Hello from Sharon.');
    });

    await fireEvent.click(getByRole('button', { name: 'Barge-In' }));
    await waitFor(() => {
      expect(panel.textContent).toMatch(/1 \/ [1-9]/);
    });
  });

  it('demonstrates a mid-turn mount: "inspect done" navigates to Analytics and calls highlightMetric in the same turn', async () => {
    const { getByLabelText, getByTestId } = render(App);

    expect(getByTestId('active-tools-list').textContent).not.toContain('highlightMetric');

    const commandInput = getByLabelText('Short command');
    await fireEvent.update(commandInput, 'inspect done');
    await fireEvent.submit(getByTestId('command-form'));

    await waitFor(() => {
      expect(getByTestId('analytics-view')).toBeTruthy();
      expect(getByTestId('active-tools-list').textContent).toContain('highlightMetric');
      expect(getByTestId('metric-done').getAttribute('data-highlighted')).toBe('true');
    });
  });
});
