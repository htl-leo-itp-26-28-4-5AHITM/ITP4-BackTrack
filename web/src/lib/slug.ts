// Dateiname/Spielername als URL- und ID-tauglicher Text.
export function slug(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// Stabile Track-ID aus Name und Startzeit: dieselbe Aktivität ergibt dieselbe ID (Duplikate erkennen).
export const trackId = (name: string, start: number) => `${slug(name)}-${start.toString(36)}`;
