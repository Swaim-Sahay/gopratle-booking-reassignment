export function formatCurrency(amount: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export function formatTimeRemaining(hoursUntilEvent: number): string {
  if (hoursUntilEvent <= 0) {
    return 'Event started';
  }
  if (hoursUntilEvent < 24) {
    const hrs = Math.floor(hoursUntilEvent);
    const mins = Math.round((hoursUntilEvent - hrs) * 60);
    return `${hrs}h ${mins}m until start`;
  }
  const days = Math.floor(hoursUntilEvent / 24);
  const remHours = Math.round(hoursUntilEvent % 24);
  return `${days}d ${remHours}h until start`;
}
