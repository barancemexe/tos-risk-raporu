import { DEFAULT_MODEL, type ProviderId } from '../providers/models.ts';
import { loadSettings, saveSettings } from './settings.ts';

const form = document.querySelector<HTMLFormElement>('#form')!;
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const hint = () => { field('model').placeholder = DEFAULT_MODEL[field('provider').value as ProviderId]; };

const s = await loadSettings();
field('provider').value = s.provider;
field('apiKey').value = s.apiKey;
field('model').value = s.model;
field('autoAnalyze').checked = s.autoAnalyze;
hint();
field('provider').addEventListener('change', () => { field('model').value = ''; field('apiKey').value = ''; hint(); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  await saveSettings({
    provider: field('provider').value as ProviderId, apiKey: field('apiKey').value.trim(),
    model: field('model').value.trim(), autoAnalyze: field('autoAnalyze').checked,
  });
  document.querySelector('#status')!.textContent = 'Kaydedildi.';
});
