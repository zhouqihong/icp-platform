'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createSeed } = require('./seed');

const dataFile = process.env.DATA_FILE
  ? path.resolve(process.env.DATA_FILE)
  : path.join(__dirname, '..', 'data', 'db.json');

let data = null;
let queue = Promise.resolve();

function persistSync() {
  const tmp = dataFile + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, dataFile);
}

function init() {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  if (fs.existsSync(dataFile)) {
    data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (!data || data.version !== 1 || !Array.isArray(data.submissions)) {
      throw new Error('数据文件结构不兼容，请备份后执行 npm run reset');
    }
  } else {
    data = createSeed();
    persistSync();
  }
  return data;
}

function get() {
  if (!data) init();
  return data;
}

function update(fn) {
  const job = queue.then(async function () {
    const result = await fn(data);
    persistSync();
    return result;
  });
  queue = job.catch(function () {});
  return job;
}

function reset() {
  data = createSeed();
  persistSync();
  return data;
}

module.exports = { init, get, update, reset, dataFile };
