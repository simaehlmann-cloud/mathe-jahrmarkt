/** „1 Kind“, „2 Kinder“: Zahl mit der passenden Einzahl oder Mehrzahl. */
export const mehrzahl = (n: number, einzahl: string, mehr: string): string => `${n} ${n === 1 ? einzahl : mehr}`;
