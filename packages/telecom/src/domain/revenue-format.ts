const AMOUNT_FORMAT = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const COUNT_FORMAT = new Intl.NumberFormat("fr-FR");
const SHARE_FORMAT = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** fr-FR uses a narrow no-break space as the group separator, which reads as no gap at small sizes. */
function widenGroupSeparator(text: string): string {
  return text.replaceAll(" ", " ");
}

/** Amount in dinars with three decimals, the layout of the V4.4 report tables ("17 804,470"). */
export function fmtDt(amount: number): string {
  return widenGroupSeparator(AMOUNT_FORMAT.format(amount));
}

/** Whole count with a group separator ("20 638"). */
export function fmtCount(count: number): string {
  return widenGroupSeparator(COUNT_FORMAT.format(count));
}

/** Percentage with one decimal and a French decimal comma ("94,7 %"). */
export function fmtShare(percent: number): string {
  return `${SHARE_FORMAT.format(Number.isFinite(percent) ? percent : 0)} %`;
}
