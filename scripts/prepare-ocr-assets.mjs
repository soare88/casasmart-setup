import { copyFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const tesseract = createRequire(require.resolve('tesseract.js'))
const core = dirname(tesseract.resolve('tesseract.js-core'))
const worker = join(dirname(require.resolve('tesseract.js/package.json')), 'dist', 'worker.min.js')
const language = join(dirname(require.resolve('@tesseract.js-data/ron/package.json')), '4.0.0_best_int', 'ron.traineddata.gz')
const destination = fileURLToPath(new URL('../public/ocr/', import.meta.url))
await mkdir(destination, { recursive: true })
await Promise.all([
  copyFile(worker, join(destination, 'worker.min.js')),
  copyFile(worker + '.LICENSE.txt', join(destination, 'worker.LICENSE.txt')),
  copyFile(join(core, 'tesseract-core-lstm.wasm.js'), join(destination, 'core.js')),
  copyFile(join(core, 'LICENSE'), join(destination, 'core.LICENSE.txt')),
  copyFile(language, join(destination, 'ron.traineddata.gz')),
  copyFile(require.resolve('pdfjs-dist/build/pdf.worker.min.mjs'), join(destination, 'pdf.worker.min.mjs')),
])
