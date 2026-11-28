'use strict';

const store = require('../server/lib/store');
store.init();
store.reset();
console.log('演示数据已重置：' + store.dataFile);
console.log('教师账号：teacher / ' + (process.env.TEACHER_PASSWORD || 'demo1234'));
