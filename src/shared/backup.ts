export const backupChannels = {
  create: 'backup:create',
  restore: 'backup:restore',
} as const

export type BackupApi = {
  create(): Promise<string | null>
  restore(): Promise<boolean>
}
