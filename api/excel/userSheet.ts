import { RANKS, type Rank } from '../../shared/systemTypes.tsx';

const HEADERS = ['name', 'u_id', 'm_id', 'rank'] as const;

export type ImportedUser = {
  row: number
  name: string
  uId: string
  mId: string
  rank: Rank | null
  qualifications: string[]
};

function cellText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim();
  }
  return '';
}

function normalizeRank(value: string): string {
  return value.replace(/["“”״׳']/g, '״');
}

function isRank(value: string): value is Rank {
  return (RANKS as readonly string[]).includes(value);
}

// The header width decides how many qualification cells each row has.
export function parseUserSheet(
  rows: unknown,
  qualifications: readonly { name: string, english: string }[],
): { users: ImportedUser[] } | { error: string } {
  if (!Array.isArray(rows) || rows.length === 0 || !Array.isArray(rows[0])) {
    return { error: 'הקובץ אינו תקין' };
  }
  const titles = rows[0].map(cellText);
  if (HEADERS.some((header, index) => titles[index] !== header)) {
    return { error: 'הכותרת חייבת להתחיל ב-name, u_id, m_id, rank' };
  }
  const width = titles.length;
  const byName = new Map(qualifications.map((item) => [item.name, item.name]));
  const byEnglish = new Map(qualifications.map((item) => [item.english.toLowerCase(), item.name]));
  const users: ImportedUser[] = [];
  const seenU = new Set<string>();
  const seenM = new Set<string>();

  for (let index = 1; index < rows.length; index += 1) {
    const cells = Array.from({ length: width }, (_, column) => cellText((rows[index] as unknown[] | undefined)?.[column]));
    if (cells.every((cell) => cell === '')) continue;
    const row = index + 1;
    const [name, uId, mId, rankText] = cells;
    if (name === '') return { error: `שורה ${row}: שם חסר` };
    if (uId === '' || mId === '') return { error: `שורה ${row}: מספר זהות או מספר אישי חסר` };
    if (seenU.has(uId)) return { error: `שורה ${row}: מספר זהות כפול בקובץ` };
    if (seenM.has(mId)) return { error: `שורה ${row}: מספר אישי כפול בקובץ` };
    seenU.add(uId);
    seenM.add(mId);
    const rankValue = rankText === '' ? '' : normalizeRank(rankText);
    if (rankValue !== '' && !isRank(rankValue)) return { error: `שורה ${row}: דרגה לא מוכרת` };
    const qualificationNames: string[] = [];
    for (const value of cells.slice(4)) {
      if (value === '' || qualificationNames.includes(value)) continue;
      const known = byName.get(value) ?? byEnglish.get(value.toLowerCase());
      if (!known) return { error: `שורה ${row}: הכשרה לא מוכרת` };
      if (!qualificationNames.includes(known)) qualificationNames.push(known);
    }
    users.push({
      row,
      name,
      uId,
      mId,
      rank: rankValue === '' ? null : rankValue,
      qualifications: qualificationNames,
    });
  }

  if (users.length === 0) return { error: 'אין משתמשים בקובץ' };
  return { users };
}
