import { mapsShareUrlSchema } from '@wherego/validation';

export const bookmarkLimit = 20;
export const bookmarkFileLimit = 128 * 1024;

export type BookmarkSource = {
  url: string;
  title: string;
};

const links = /https:\/\/[^\s<>"'）)]+/g;

export function bookmarkLinks(text: string): BookmarkSource[] {
  return (text.match(links) || []).map((url) => ({
    url: url.replace(/[,.;]+$/, ''),
    title: '',
  }));
}

// Takeout CSV의 따옴표, 쉼표, 줄바꿈과 UTF-8 BOM을 처리한다.
export function bookmarkCsv(text: string): BookmarkSource[] {
  const records =
    text
      .replace(/^\uFEFF/, '')
      .match(/(?:"(?:[^"]|"")*"|[^,\r\n]+|,|\r\n|[\r\n])/g) || [];
  const rows: string[][] = [];
  let row = [''];
  for (const token of records) {
    if (token === ',') row.push('');
    else if (/^[\r\n]/.test(token)) {
      rows.push(row);
      row = [''];
    } else {
      row[row.length - 1] += token.startsWith('"')
        ? token.slice(1, -1).replace(/""/g, '"')
        : token;
    }
  }
  rows.push(row);
  const urlNames = [
    'url',
    'item_content_url',
    'item content url',
    '주소',
    '링크',
    'ウェブリンク',
  ];
  const titleNames = ['title', 'name', '제목', 'タイトル'];
  // Google은 목록 설명과 빈 줄을 열 이름보다 앞에 배치할 수 있다.
  const headings = rows.map((cells) =>
    cells.map((cell) => cell.trim().toLowerCase()),
  );
  const headerIndex = headings.findIndex(
    (cells) =>
      cells.some((cell) => urlNames.includes(cell)) &&
      cells.some((cell) => titleNames.includes(cell)),
  );
  if (headerIndex < 0) return [];
  const header = headings[headerIndex]!;
  const urlIndex = header.findIndex((cell) => urlNames.includes(cell));
  const titleIndex = header.findIndex((cell) => titleNames.includes(cell));
  return rows
    .slice(headerIndex + 1)
    .filter((cells) => cells.some((cell) => cell.trim()))
    .map((cells) => ({
      url: cells[urlIndex]?.trim() || '',
      title: cells[titleIndex]?.trim() || '',
    }));
}

export function bookmarkUrl(source: BookmarkSource): string {
  return mapsShareUrlSchema.parse(source.url);
}

export function bookmarkKey(
  title: string,
  location?: { latitude: number; longitude: number } | null,
): string {
  const name = title
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return location
    ? JSON.stringify([
        name,
        location.latitude.toFixed(5),
        location.longitude.toFixed(5),
      ])
    : name;
}
