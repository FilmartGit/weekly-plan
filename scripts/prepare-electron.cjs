const { spawnSync } = require('node:child_process')

if (process.platform === 'win32' && !process.env.ELECTRON_EXEC_PATH) {
  // Electron installs its binary on demand, but electron-vite reads path.txt directly.
  const installer = require.resolve('electron/install.js')
  const result = spawnSync(process.execPath, [installer], { stdio: 'inherit' })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
