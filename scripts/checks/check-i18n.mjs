// 한국어·영어·일본어 문구가 빠지거나 다른 언어가 섞이면 검사를 실패시킨다.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const sourceRoot = join(root, 'apps/mobile/src');
const dictionary = JSON.parse(
  readFileSync(join(sourceRoot, 'features/localization/messages.json'), 'utf8'),
);
const hangul = /[가-힣]/;
const problems = [];

// 값 자리표시자는 언어와 관계없이 원문과 같아야 화면에 값이 빠지지 않는다.
function placeholders(text) {
  return [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(',');
}

for (const [source, entry] of Object.entries(dictionary)) {
  const [english, japanese] = entry;
  if (!english?.trim() || !japanese?.trim())
    problems.push(`번역 누락: ${source}`);
  if (hangul.test(english ?? '') || hangul.test(japanese ?? ''))
    problems.push(`번역문에 한글 포함: ${source}`);
  for (const text of [english, japanese])
    if (text && placeholders(text) !== placeholders(source))
      problems.push(`자리표시자 불일치: ${source}`);
}

function sourceFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

// t('문구')로 호출한 고정 문구는 모두 사전에 있어야 한다.
const translatedCall = /(?:^|[^\w.])t\(\s*'((?:[^'\\\n]|\\.)*)'/g;
for (const file of sourceFiles(sourceRoot)) {
  const code = readFileSync(file, 'utf8');
  for (const match of code.matchAll(translatedCall)) {
    const source = match[1].replace(/\\n/g, '\n').replace(/\\'/g, "'");
    if (hangul.test(source) && !dictionary[source])
      problems.push(`${relative(root, file)}: 사전에 없는 문구 "${source}"`);
  }
}

// 화면에 그대로 보여 주는 여행지·가이드 데이터도 세 언어를 모두 갖춰야 한다.
const catalogFiles = [
  'features/workspace/community/model/cityGuides.ts',
  'features/workspace/home/model/homeConciergeCatalog.ts',
  'features/workspace/planning/model/destinationCatalog.ts',
  'features/workspace/planning/model/countryRegions.ts',
  'features/workspace/schedule/model/scheduleStarters.ts',
];
for (const file of catalogFiles) {
  const code = readFileSync(join(sourceRoot, file), 'utf8').replace(
    /^\s*\/\/.*$/gm,
    '',
  );
  for (const match of code.matchAll(/'((?:[^'\\\n]|\\.)*)'/g))
    if (
      hangul.test(match[1]) &&
      !/[ㄱ-ㅎ]/.test(match[1]) &&
      !dictionary[match[1]]
    )
      problems.push(`${file}: 사전에 없는 데이터 "${match[1]}"`);
}

if (problems.length) {
  console.error(`언어 검사 실패 ${problems.length}건`);
  for (const problem of problems.slice(0, 60)) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(`언어 검사 통과: ${Object.keys(dictionary).length}개 문구`);
