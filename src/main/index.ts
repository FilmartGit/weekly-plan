import { randomUUID } from 'node:crypto'
import { copyFile, lstat, mkdir, rm, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { appearanceChannels, defaultAppearance } from '../shared/appearance'
import { backupChannels } from '../shared/backup'
import { goalChannels } from '../shared/goals'
import { rendererDevOrigin } from '../shared/renderer-dev'
import { taskChannels, type NewEntry, type NewNote, type NewTask, type TaskUpdate } from '../shared/tasks'
import { applyAppearance, changeAppearance, loadAppearance, themeIcon } from './appearance'
import { activeDataDirectory, attachmentKey, createBackup, restoreBackup, validAttachmentPath } from './backup'
import { openTaskStore, type StoredFile } from './task-store'

type TaskStore = ReturnType<typeof openTaskStore>

let plannerWindow: BrowserWindow | null = null
let appearance = defaultAppearance
let taskStore: TaskStore | undefined
let dataDirectory: string | undefined
let backupBusy = false
let attachmentOperations = 0
let noteFileSelection: { taskId: number; token: string; sources: string[] } | undefined
const plannerUrl = import.meta.env.DEV && !app.isPackaged && process.env.ELECTRON_RENDERER_URL === rendererDevOrigin
  ? rendererDevOrigin + '/'
  : pathToFileURL(join(__dirname, '../renderer/index.html')).href

function requirePlanner(event: IpcMainInvokeEvent): void {
  if (event.sender !== plannerWindow?.webContents ||
      event.senderFrame !== event.sender.mainFrame ||
      event.senderFrame?.url !== plannerUrl) {
    throw new Error('Запрос не из окна планировщика.')
  }
}

function getTaskStore(): TaskStore {
  taskStore ??= openTaskStore(join(getDataDirectory(), 'tasks.sqlite'))
  return taskStore
}

function storeFor(event: IpcMainInvokeEvent): TaskStore {
  requirePlanner(event)
  if (backupBusy) throw new Error('Дождитесь завершения работы с резервной копией.')
  return getTaskStore()
}

function getDataDirectory(): string {
  return dataDirectory ??= activeDataDirectory(app.getPath('userData'))
}

function attachmentRoot() {
  return join(getDataDirectory(), 'attachments')
}

async function withAttachmentOperation<T>(action: () => Promise<T>): Promise<T> {
  attachmentOperations++
  try {
    return await action()
  } finally {
    attachmentOperations--
  }
}

async function withBackup<T>(event: IpcMainInvokeEvent, action: (window: BrowserWindow) => Promise<T>): Promise<T> {
  requirePlanner(event)
  const window = plannerWindow
  if (!window || backupBusy || attachmentOperations) throw new Error('Сначала завершите текущую операцию.')
  backupBusy = true
  try {
    return await action(window)
  } finally {
    backupBusy = false
  }
}

async function attachmentRootExists(root: string): Promise<boolean> {
  const info = await lstat(root).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (info && !info.isDirectory()) throw new Error('Некорректная папка вложений.')
  return Boolean(info)
}

async function chooseFiles(event: IpcMainInvokeEvent, multiple: boolean): Promise<string[]> {
  const owner = BrowserWindow.fromWebContents(event.sender)
  if (!owner) throw new Error('Окно планировщика закрыто.')

  const { canceled, filePaths } = await dialog.showOpenDialog(owner, {
    title: 'Добавить вложение',
    properties: multiple ? ['openFile', 'multiSelections'] : ['openFile'],
  })
  return canceled || owner.isDestroyed() ? [] : filePaths
}

async function discardCopy(store: TaskStore, storageKey: string) {
  try {
    if (!attachmentKey.test(storageKey) || !store.canDiscardAttachmentCopy(storageKey)) return
    const root = attachmentRoot()
    if (await attachmentRootExists(root)) {
      await rm(join(root, storageKey), { recursive: true, force: true })
    }
    store.finishAttachmentCleanup(storageKey)
  } catch (error) {
    // Leave the cleanup entry in SQLite so the next launch can retry it.
    console.error('Не удалось удалить копию вложения:', error)
  }
}

async function copyAttachment(store: TaskStore, source: string): Promise<StoredFile> {
  if (!(await stat(source)).isFile()) throw new Error('Выбранный путь не является файлом.')

  const name = basename(source)
  const storageKey = randomUUID()
  const root = attachmentRoot()
  if (!(await attachmentRootExists(root))) await mkdir(root, { recursive: true })
  const directory = join(root, storageKey)
  // The copy stays in the cleanup queue until its attachment is committed.
  store.reserveAttachmentCopy(storageKey)
  try {
    await mkdir(directory)
  } catch (error) {
    // mkdir did not create this directory; in particular, don't remove an existing one.
    store.finishAttachmentCleanup(storageKey)
    throw error
  }
  try {
    await copyFile(source, join(directory, name))
    return { name, storageKey }
  } catch (error) {
    await discardCopy(store, storageKey)
    throw error
  }
}

async function attachFile(event: IpcMainInvokeEvent, taskId: number) {
  const store = storeFor(event)
  const [source] = await chooseFiles(event, false)
  if (!source) return null
  const file = await copyAttachment(store, source)
  try {
    return store.addAttachment(taskId, file)
  } catch (error) {
    await discardCopy(store, file.storageKey)
    throw error
  }
}

async function chooseNoteFiles(event: IpcMainInvokeEvent, taskId: number) {
  storeFor(event)
  const sources = await chooseFiles(event, true)
  if (sources.length === 0) return null
  const token = randomUUID()
  noteFileSelection = { taskId, token, sources }
  return { token, names: sources.map((source) => basename(source)) }
}

async function addNote(event: IpcMainInvokeEvent, input: NewNote) {
  const store = storeFor(event)
  const selection = input.fileToken === null ? undefined : noteFileSelection
  if (input.fileToken !== null && (!selection || selection.token !== input.fileToken || selection.taskId !== input.taskId)) {
    throw new Error('Выберите файлы для заметки повторно.')
  }
  if (selection) noteFileSelection = undefined

  const files: StoredFile[] = []
  try {
    for (const source of selection?.sources ?? []) {
      files.push(await copyAttachment(store, source))
    }
    return store.addNote(input.taskId, input.text, files)
  } catch (error) {
    await Promise.all(files.map(({ storageKey }) => discardCopy(store, storageKey)))
    if (selection && !noteFileSelection && plannerWindow?.webContents === event.sender) {
      noteFileSelection = selection
    }
    throw error
  }
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: appearance.mode === 'night' ? '#111317' : '#fffefa',
    icon: themeIcon(appearance.theme),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  if (process.platform !== 'darwin') window.setMenuBarVisibility(false)
  plannerWindow = window
  window.once('closed', () => {
    plannerWindow = null
    noteFileSelection = undefined
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-frame-navigate', (event) => event.preventDefault())
  window.webContents.on('will-redirect', (event) => event.preventDefault())

  void window.loadURL(plannerUrl).catch((error: unknown) => {
    console.error('Не удалось открыть интерфейс приложения:', error)
    app.exit(1)
  })
}

function showPlannerWindow(): void {
  const window = plannerWindow
  if (!window) {
    createWindow()
    return
  }

  if (window.isMinimized()) window.restore()
  if (!window.isVisible()) window.show()
  window.focus()
}

async function startPlanner(): Promise<void> {
  // Only the primary instance gets here; no new attachment operations can start before the window opens.
  try {
    const store = getTaskStore()
    for (const storageKey of store.pendingAttachmentCleanup()) await discardCopy(store, storageKey)
  } catch (error) {
    console.error('Не удалось восстановить операции с вложениями:', error)
  }

  appearance = loadAppearance()
  applyAppearance(appearance, null, true)
  ipcMain.handle(appearanceChannels.get, (event) => {
    requirePlanner(event)
    return appearance
  })
  ipcMain.handle(appearanceChannels.change, (event, change: unknown) => {
    requirePlanner(event)
    const previous = appearance
    appearance = changeAppearance(previous, change)
    if (appearance !== previous) applyAppearance(appearance, plannerWindow, appearance.theme !== previous.theme)
    return appearance
  })
  ipcMain.handle(backupChannels.create, (event) => withBackup(event, async (window) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: 'Куда сохранить резервную копию',
      properties: ['openDirectory', 'createDirectory'],
    })
    if (canceled || !filePaths[0] || window.isDestroyed()) return null
    return createBackup(getTaskStore(), getDataDirectory(), filePaths[0])
  }))
  ipcMain.handle(backupChannels.restore, (event) => withBackup(event, async (window) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: 'Выберите папку резервной копии «Недельного плана»',
      properties: ['openDirectory'],
    })
    if (canceled || !filePaths[0] || window.isDestroyed()) return false
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning',
      buttons: ['Отмена', 'Восстановить'],
      defaultId: 0,
      cancelId: 0,
      message: 'Заменить текущие задачи данными из резервной копии?',
      detail: 'Текущий набор данных останется на диске. Для работы будет открыт восстановленный набор.',
    })
    if (response !== 1 || window.isDestroyed()) return false
    const restored = await restoreBackup(app.getPath('userData'), filePaths[0])
    const previous = taskStore
    dataDirectory = restored.directory
    taskStore = restored.store
    noteFileSelection = undefined
    previous?.close()
    setImmediate(() => { if (!window.isDestroyed()) window.webContents.reload() })
    return true
  }))
  ipcMain.handle(taskChannels.list, (event) => storeFor(event).list())
  ipcMain.handle(taskChannels.statistics, (event) => storeFor(event).statistics())
  ipcMain.handle(goalChannels.list, (event) => storeFor(event).listGoals())
  ipcMain.handle(goalChannels.create, (event, title: string) => storeFor(event).createGoal(title))
  ipcMain.handle(goalChannels.setColor, (event, id: number, color: unknown) => storeFor(event).setGoalColor(id, color))
  ipcMain.handle(goalChannels.remove, (event, id: number) => storeFor(event).removeGoal(id))
  ipcMain.handle(taskChannels.create, (event, input: NewTask) => storeFor(event).create(input))
  ipcMain.handle(taskChannels.update, (event, input: TaskUpdate) => storeFor(event).update(input))
  ipcMain.handle(taskChannels.setDone, (event, taskId: number, done: boolean) => storeFor(event).setDone(taskId, done))
  ipcMain.handle(taskChannels.setPredecessor, (event, taskId: number, predecessorId: number | null) =>
    storeFor(event).setPredecessor(taskId, predecessorId))
  ipcMain.handle(taskChannels.remove, (event, taskId: number) => withAttachmentOperation(async () => {
    const store = storeFor(event)
    const files = store.remove(taskId)
    if (noteFileSelection?.taskId === taskId) noteFileSelection = undefined
    await Promise.all(files.map((storageKey) => discardCopy(store, storageKey)))
  }))
  ipcMain.handle(taskChannels.details, (event, taskId: number) => storeFor(event).details(taskId))
  ipcMain.handle(taskChannels.addTag, (event, taskId: number, name: unknown) => storeFor(event).addTag(taskId, name))
  ipcMain.handle(taskChannels.removeTag, (event, taskId: number, tagId: number) => storeFor(event).removeTag(taskId, tagId))
  ipcMain.handle(taskChannels.addEntry, (event, input: NewEntry) => storeFor(event).addEntry(input))
  ipcMain.handle(taskChannels.chooseNoteFiles, (event, taskId: number) =>
    withAttachmentOperation(() => chooseNoteFiles(event, taskId)))
  ipcMain.handle(taskChannels.addNote, (event, input: NewNote) =>
    withAttachmentOperation(() => addNote(event, input)))
  ipcMain.handle(taskChannels.setSubtaskDone, (event, taskId: number, entryId: number, done: boolean) =>
    storeFor(event).setSubtaskDone(taskId, entryId, done))
  ipcMain.handle(taskChannels.removeSubtask, (event, taskId: number, entryId: number) =>
    storeFor(event).removeSubtask(taskId, entryId))
  ipcMain.handle(taskChannels.removeTime, (event, taskId: number, entryId: number) =>
    storeFor(event).removeTime(taskId, entryId))
  ipcMain.handle(taskChannels.attachFile, (event, taskId: number) =>
    withAttachmentOperation(() => attachFile(event, taskId)))
  ipcMain.handle(taskChannels.removeAttachment, (event, taskId: number, attachmentId: number) => withAttachmentOperation(async () => {
    const store = storeFor(event)
    const storageKey = store.removeAttachment(taskId, attachmentId)
    if (storageKey) await discardCopy(store, storageKey)
  }))
  ipcMain.handle(taskChannels.openAttachment, async (event, taskId: number, attachmentId: number) => {
    const file = storeFor(event).attachment(taskId, attachmentId)
    if (!validAttachmentPath(file)) throw new Error('Некорректный путь вложения.')
    const result = await shell.openPath(join(attachmentRoot(), file.storageKey, file.name))
    if (result) throw new Error(result)
  })
  createWindow()
  app.on('activate', showPlannerWindow)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  const ready = app.whenReady().then(startPlanner)
  app.on('second-instance', () => { void ready.then(showPlannerWindow) })
  app.on('will-quit', () => taskStore?.close())
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
