import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { extname, join } from 'node:path';

export function buildDate(name) {
  const date = /_(\d{2})(\d{2})(\d{2})_Ver\d{2}$/.exec(name);
  return `20${date[1]}-${date[2]}-${date[3]}`;
}

export function outputDirectory(parent, name) {
  const directory = join(parent, name);
  mkdirSync(directory, { recursive: true });
  if (!lstatSync(directory).isDirectory())
    throw new Error(`일반 출력 폴더가 아닙니다: ${directory}`);
  return directory;
}

function reviewPath(name) {
  return `검수/${buildDate(name)}/${name}`;
}

export function recordBuildEvidence(output, name, partial, filename, options) {
  const reviews = outputDirectory(output, '검수');
  const folder = outputDirectory(outputDirectory(reviews, buildDate(name)), name);
  const { variant, versionName, versionCode, mapping, qaDirectory } = options;
  const manifestPath = join(folder, 'build.json');
  const previous = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : {};
  const files = {
    ...previous.files,
    [extname(filename).slice(1)]: {
      name: filename,
      bytes: statSync(partial).size,
      sha256: createHash('sha256').update(readFileSync(partial)).digest('hex'),
    },
  };
  const mappingTarget = join(folder, 'mapping.txt');
  if (mapping && !existsSync(mappingTarget)) copyFileSync(mapping, mappingTarget);
  const attachments = join(folder, '첨부');
  // 같은 Gradle 실행에서 두 형식을 내보낼 때도 검수 원본은 한 번만 보관한다.
  if (qaDirectory && !existsSync(attachments)) {
    if (!lstatSync(qaDirectory).isDirectory())
      throw new Error(`검수 자료 경로는 일반 폴더여야 합니다: ${qaDirectory}`);
    const stagedAttachments = mkdtempSync(join(folder, '.첨부-'));
    cpSync(qaDirectory, stagedAttachments, {
      recursive: true,
      force: false,
      errorOnExist: true,
      filter: (path) => !lstatSync(path).isSymbolicLink(),
    });
    renameSync(stagedAttachments, attachments);
  }
  writeFileSync(
    manifestPath,
    JSON.stringify({ name, date: buildDate(name), variant, versionName, versionCode, files }, null, 2) + '\n',
  );
  writeFileSync(
    join(folder, 'SHA256.txt'),
    Object.values(files).map((file) => `${file.sha256}  ${file.name}\n`).join(''),
  );
}

export function updateLatestBuild(output, name, filenames) {
  const review = reviewPath(name);
  const links = filenames.map((filename) => `- [${filename}](${filename})`);
  const evidence = ['build.json', 'SHA256.txt', 'mapping.txt', '첨부']
    .filter((file) => existsSync(join(output, review, file)))
    .map((file) => `- [${file}](${review}/${file})`);
  writeFileSync(
    join(output, '최신-빌드.md'),
    ['# 최신 Android 빌드', '', ...links, '', ...evidence, ''].join('\n'),
  );
}
