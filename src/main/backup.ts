import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, lstatSync, readFileSync } from 'node:fs'
import { copyFile, lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openTaskStore, taskStoreVersion, type StoredFile } from './task-store'

const databaseName = 'tasks.sqlite'
const manifestName = 'weekly-plan-backup.json'
const activeName = 'active-data'
const dataFolder = 'data-sets'
const backupFormat = 'weekly-plan-backup'
export const attachmentKey = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/

type TaskStore = ReturnType<typeof openTaskStore>
type Checksums = Record<string, string>

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

export function activeDataDirectory(profile: string): string {
  let id: string
  try {
    id = readFileSync(join(profile, activeName), 'utf8').trim()
  } catch (error) {
    if (!isMissing(error)) throw error
    return profile
  }
  if (!attachmentKey.test(id)) throw new Error('Некорректный указатель на данные приложения.')
  const root = join(profile, dataFolder)
  const directory = join(root, id)
  if (!lstatSync(root).isDirectory() || !lstatSync(directory).isDirectory() ||
      !lstatSync(join(directory, databaseName)).isFile()) {
    throw new Error('Не удалось найти восстановленные данные приложения.')
  }
  return directory
}

export function validAttachmentPath({ name, storageKey }: StoredFile): boolean {
  if (!attachmentKey.test(storageKey) || !name || name !== basename(name) || name === '.' || name === '..') return false
  return process.platform !== 'win32' ||
    (!/[<>:"/\\|?*\u0000-\u001f]|[. ]$/.test(name) &&
      !/^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(name))
}

async function requireFile(path: string) {
  if (!(await lstat(path)).isFile()) throw new Error('В резервной копии ожидался обычный файл.')
}

async function requireDirectory(path: string) {
  if (!(await lstat(path)).isDirectory()) throw new Error('Ожидалась обычная папка, а не ссылка.')
}

async function checksum(path: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

async function copyAttachments(from: string, to: string, files: StoredFile[], expected?: Checksums): Promise<Checksums> {
  const checksums: Checksums = {}
  if (files.length) {
    await requireDirectory(join(from, 'attachments'))
    await mkdir(join(to, 'attachments'))
  }
  for (const file of files) {
    if (!validAttachmentPath(file)) throw new Error('В базе указан некорректный путь вложения.')
    const sourceDirectory = join(from, 'attachments', file.storageKey)
    await requireDirectory(sourceDirectory)
    const source = join(sourceDirectory, file.name)
    await requireFile(source)
    const destinationDirectory = join(to, 'attachments', file.storageKey)
    await mkdir(destinationDirectory)
    const destination = join(destinationDirectory, file.name)
    await copyFile(source, destination)
    const hash = await checksum(destination)
    if (expected && hash !== expected[file.storageKey]) {
      throw new Error('Вложение повреждено: ' + file.name)
    }
    checksums[file.storageKey] = hash
  }
  return checksums
}

function validateDatabase(path: string) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    if (db.prepare('PRAGMA user_version').get()?.user_version !== taskStoreVersion) {
      throw new Error('Эта версия резервной копии SQLite не поддерживается.')
    }
    const integrity = db.prepare('PRAGMA quick_check').all()
    if (integrity.length !== 1 || integrity[0].quick_check !== 'ok' || db.prepare('PRAGMA foreign_key_check').get()) {
      throw new Error('Резервная база SQLite повреждена.')
    }
  } finally {
    db.close()
  }
}

function readManifest(raw: string): { database: string; attachments: Checksums } {
  const value: unknown = JSON.parse(raw)
  if (!value || typeof value !== 'object' || !('format' in value) || value.format !== backupFormat ||
      !('version' in value) || value.version !== 1 ||
      !('database' in value) || typeof value.database !== 'string' ||
      !('attachments' in value) || !value.attachments || typeof value.attachments !== 'object' ||
      Array.isArray(value.attachments)) {
    throw new Error('Неизвестный формат резервной копии.')
  }
  return { database: value.database, attachments: value.attachments as Checksums }
}

async function discardStaging(path: string) {
  await rm(path, { recursive: true, force: true }).catch((error: unknown) => {
    console.error('Не удалось очистить временные данные резервной копии:', error)
  })
}

export async function createBackup(store: TaskStore, directory: string, parent: string): Promise<string> {
  const id = randomUUID()
  const staging = join(parent, '.weekly-plan-' + id + '.tmp')
  const timestamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-')
  const destination = join(parent, 'Weekly Plan ' + timestamp + ' ' + id.slice(0, 8))
  await mkdir(staging, { mode: 0o700 })
  try {
    const database = join(staging, databaseName)
    await store.backupTo(database)
    const attachments = await copyAttachments(directory, staging, store.backupAttachments())
    const manifest = { format: backupFormat, version: 1, database: await checksum(database), attachments }
    await writeFile(join(staging, manifestName), JSON.stringify(manifest) + '\n', { flag: 'wx', flush: true, mode: 0o600 })
    await rename(staging, destination)
    return destination
  } catch (error) {
    await discardStaging(staging)
    throw error
  }
}

export async function restoreBackup(profile: string, source: string): Promise<{ directory: string; store: TaskStore }> {
  await requireDirectory(source)
  const manifestPath = join(source, manifestName)
  const sourceDatabase = join(source, databaseName)
  await requireFile(manifestPath)
  await requireFile(sourceDatabase)
  const manifest = readManifest(await readFile(manifestPath, 'utf8'))
  const dataRoot = join(profile, dataFolder)
  await mkdir(dataRoot, { recursive: true, mode: 0o700 })
  await requireDirectory(dataRoot)
  const id = randomUUID()
  const directory = join(dataRoot, id)
  const marker = join(profile, '.' + activeName + '-' + id)
  await mkdir(directory, { mode: 0o700 })
  let store: TaskStore | undefined
  try {
    const database = join(directory, databaseName)
    await copyFile(sourceDatabase, database)
    if (await checksum(database) !== manifest.database) throw new Error('Резервная база SQLite повреждена.')
    validateDatabase(database)
    store = openTaskStore(database)
    const files = store.backupAttachments()
    if (files.length !== Object.keys(manifest.attachments).length) throw new Error('Список вложений не совпадает с базой.')
    await copyAttachments(source, directory, files, manifest.attachments)
    await writeFile(marker, id + '\n', { flag: 'wx', flush: true, mode: 0o600 })
    // One atomic switch selects both the database and the attachments on the next launch.
    await rename(marker, join(profile, activeName))
    return { directory, store }
  } catch (error) {
    store?.close()
    await discardStaging(directory)
    await discardStaging(marker)
    throw error
  }
}
