export function normalizePathSeparators(input: string): string {
  return input.replace(/\\/g, '/');
}

export function getFileExtension(inputPath: string): string {
  const normalized = normalizePathSeparators(inputPath).toLowerCase();
  const fileName = normalized.split('/').pop() ?? normalized;
  const index = fileName.lastIndexOf('.');
  if (index < 0) {
    return '';
  }

  return fileName.slice(index);
}

export function getFileNameWithoutExtension(inputPath: string): string {
  const normalized = normalizePathSeparators(inputPath);
  const fileName = normalized.split('/').pop() ?? normalized;
  const index = fileName.lastIndexOf('.');
  if (index <= 0) {
    return fileName;
  }

  return fileName.slice(0, index);
}

export function getFileName(inputPath: string): string {
  const normalized = normalizePathSeparators(inputPath);
  return normalized.split('/').pop() ?? normalized;
}

export function getDirectoryPath(inputPath: string): string {
  const normalized = normalizePathSeparators(inputPath);
  const index = normalized.lastIndexOf('/');
  if (index <= 0) {
    return '';
  }

  return normalized.slice(0, index);
}

export function joinDirectoryAndName(directoryPath: string, fileName: string): string {
  if (directoryPath.length === 0) {
    return fileName;
  }

  return `${directoryPath}/${fileName}`;
}
