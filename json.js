// dumpMessages.js - 用于查看消息JSON，特别是垃圾桶点击指令
const mineflayer = require('mineflayer');

// ==================== 配置 ====================
const SERVER_HOST = 'play.simpfun.cn';
const SERVER_PORT = 21874;
const USERNAME = 'ae1';  // 可自定义，如果未注册脚本会自动注册
const PASSWORD = '123456';
// =============================================

const bot = mineflayer.createBot({
  host: SERVER_HOST,
  port: SERVER_PORT,
  username: USERNAME,
  auth: 'offline',
  version: '1.20.1' // 确保版本与服务器兼容
});

// ---------- 自动注册/登录处理 ----------
let authType = null; // 'register' 或 'login'

bot.once('login', () => {
  console.log('已连接，等待认证箱子...');
});

bot.on('windowOpen', (window) => {
  const title = window.title.getText ? window.title.getText() : window.title.toString();
  console.log(`打开箱子，标题: ${title}`);

  // 注册箱子
  if (title.includes('注册')) {
    authType = 'register';
    console.log('注册箱子，点击槽位24...');
    try {
      bot.clickWindow(24, 0, 0);
      setTimeout(() => {
        bot.chat(`/reg ${PASSWORD} ${PASSWORD}`);
        setTimeout(() => {
          bot.chat(`/l ${PASSWORD}`);
        }, 1500);
      }, 1000);
    } catch (err) {
      console.error('点击注册槽位失败:', err);
    }
    return;
  }

  // 登录箱子
  if (title.includes('登录')) {
    authType = 'login';
    console.log('登录箱子，点击槽位20...');
    try {
      bot.clickWindow(20, 0, 0);
      setTimeout(() => {
        bot.chat(`/l ${PASSWORD}`);
      }, 1000);
    } catch (err) {
      console.error('点击登录槽位失败:', err);
    }
    return;
  }
});

bot.on('windowClose', (window) => {
  const title = window.title.getText ? window.title.getText() : window.title.toString();
  console.log(`箱子关闭，标题: ${title}`);
  if (authType && (title.includes('注册') || title.includes('登录'))) {
    console.log('认证完成，已进入世界，开始监听消息...');
    authType = null;
  }
});

bot.on('spawn', () => {
  console.log('已进入世界，等待消息...');
});

// ---------- 核心：输出所有消息的JSON ----------
bot.on('message', (message) => {
  // 将消息对象转换为JSON并打印
  console.log('收到消息（JSON）:', JSON.stringify(message, null, 2));
});

// ---------- 错误处理 ----------
bot.on('error', (err) => {
  console.error('错误:', err);
});

bot.on('kicked', (reason) => {
  console.log('被踢出:', reason);
});