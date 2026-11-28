export function formatEurPerLiter(value: number | null | undefined, decimals = 3): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} €/L`;
}

export function formatSignedEurPerLiter(value: number | null | undefined, decimals = 3): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} €/L`;
}

export function formatCentsDelta(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const cents = value * 100;
  const sign = cents > 0 ? '+' : '';
  return `${sign}${cents.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ¢/L`;
}

export function formatSignedPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

export function formatUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `$${value.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatEur(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `€${value.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatItDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const dt = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const dt = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
  });
}

export function formatMonthYear(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const dt = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('it-IT', {
    month: 'short',
    year: '2-digit',
  });
}

export function formatItTime(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return '—';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatEurPerKwh(value: number | null | undefined, decimals = 3): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} €/kWh`;
}

export function formatEurPerMwh(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €/MWh`;
}

export function formatEurPerSmc(value: number | null | undefined, decimals = 3): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} €/Smc`;
}

export function formatSignedCentsKwh(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} c€/kWh`;
}

export function formatMonthLabel(ym: string | null | undefined): string {
  if (!ym || ym.length < 7) return ym ?? '—';
  const dt = new Date(`${ym}-01T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return ym;
  return dt.toLocaleDateString('it-IT', {
    month: 'short',
    year: 'numeric',
  });
}
