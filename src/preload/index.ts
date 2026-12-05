import { contextBridge, ipcRenderer } from 'electron'
import { appearanceChannels, type AppearanceApi } from '../shared/appearance'
import { backupChannels, type BackupApi } from '../shared/backup'
import { goalChannels, type GoalApi } from '../shared/goals'
import { taskChannels, type TaskApi } from '../shared/tasks'

const tasks: TaskApi = {
  list: () => ipcRenderer.invoke(taskChannels.list),
  statistics: () => ipcRenderer.invoke(taskChannels.statistics),
  create: (input) => ipcRenderer.invoke(taskChannels.create, input),
  update: (input) => ipcRenderer.invoke(taskChannels.update, input),
  setDone: (taskId, done) => ipcRenderer.invoke(taskChannels.setDone, taskId, done),
  setPredecessor: (taskId, predecessorId) => ipcRenderer.invoke(taskChannels.setPredecessor, taskId, predecessorId),
  remove: (taskId) => ipcRenderer.invoke(taskChannels.remove, taskId),
  details: (taskId) => ipcRenderer.invoke(taskChannels.details, taskId),
  addTag: (taskId, name) => ipcRenderer.invoke(taskChannels.addTag, taskId, name),
  removeTag: (taskId, tagId) => ipcRenderer.invoke(taskChannels.removeTag, taskId, tagId),
  addEntry: (input) => ipcRenderer.invoke(taskChannels.addEntry, input),
  chooseNoteFiles: (taskId) => ipcRenderer.invoke(taskChannels.chooseNoteFiles, taskId),
  addNote: (input) => ipcRenderer.invoke(taskChannels.addNote, input),
  setSubtaskDone: (taskId, entryId, done) => ipcRenderer.invoke(taskChannels.setSubtaskDone, taskId, entryId, done),
  removeSubtask: (taskId, entryId) => ipcRenderer.invoke(taskChannels.removeSubtask, taskId, entryId),
  removeTime: (taskId, entryId) => ipcRenderer.invoke(taskChannels.removeTime, taskId, entryId),
  attachFile: (taskId) => ipcRenderer.invoke(taskChannels.attachFile, taskId),
  openAttachment: (taskId, attachmentId) => ipcRenderer.invoke(taskChannels.openAttachment, taskId, attachmentId),
  removeAttachment: (taskId, attachmentId) => ipcRenderer.invoke(taskChannels.removeAttachment, taskId, attachmentId),
}

contextBridge.exposeInMainWorld('tasks', tasks)

const goals: GoalApi = {
  list: () => ipcRenderer.invoke(goalChannels.list),
  create: (title) => ipcRenderer.invoke(goalChannels.create, title),
  setColor: (id, color) => ipcRenderer.invoke(goalChannels.setColor, id, color),
  remove: (id) => ipcRenderer.invoke(goalChannels.remove, id),
}
contextBridge.exposeInMainWorld('goals', goals)

const appearance: AppearanceApi = {
  get: () => ipcRenderer.invoke(appearanceChannels.get),
  change: (change) => ipcRenderer.invoke(appearanceChannels.change, change),
}
contextBridge.exposeInMainWorld('appearance', appearance)

const backup: BackupApi = {
  create: () => ipcRenderer.invoke(backupChannels.create),
  restore: () => ipcRenderer.invoke(backupChannels.restore),
}
contextBridge.exposeInMainWorld('backup', backup)
