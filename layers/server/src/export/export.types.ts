export interface BlueprintFile {
  path: string;
  driveName: string;
  content: string;
  contentType: string;
}

export interface GeneratedBlueprint {
  presetId: string;
  title: string;
  field: string | null;
  domain: string | null;
  scale: string;
  files: BlueprintFile[];
}

export interface GithubExportResult {
  provider: 'github';
  repoName: string;
  fullName: string;
  htmlUrl: string;
  isPrivate: boolean;
  filesExported: string[];
  exportedAt: string;
}

export interface DriveAuthUrlResult {
  authUrl: string;
  scope: string;
  expiresInSeconds: number;
}

export interface DriveExportResult {
  provider: 'google_drive';
  folderId: string;
  folderName: string;
  folderUrl: string;
  filesExported: string[];
  exportedAt: string;
}
