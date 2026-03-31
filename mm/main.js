// main.js - 密码尝试专用机器人
const mineflayer = require('mineflayer');
const fs = require('fs');
const path = require('path');

// 读取配置文件
const config = JSON.parse(fs.readFileSync('config.json', 'utf8'));

// 命令管理器（极简版）
class CommandManager {
  constructor(bot, prefix = '!') {
    this.bot = bot;
    this.prefix = prefix;
    this.commands = new Map();
    this.bot.on('message', (message) => this.handleMessageEvent(message));
  }

  handleMessageEvent(message) {
    const text = message.toString();
    // 匹配私聊格式 [发送者 -> 接收者] 消息
    const privateMatch = text.match(/^\[([^\]]+)\s*->\s*([^\]]+)\]\s+(.*)/);
    if (privateMatch) {
      const sender = privateMatch[1].trim();
      const receiver = privateMatch[2].trim();
      const msg = privateMatch[3];
      if (receiver === '我' || receiver === this.bot.username) {
        this.handleMessage(sender, msg);
      }
    }
  }

  handleMessage(username, message) {
    if (!message.startsWith(this.prefix)) return;
    const args = message.slice(this.prefix.length).trim().split(/ +/);
    const commandName = args.shift().toLowerCase();
    const command = this.commands.get(commandName);
    if (command) {
      try {
        command.execute(username, args);
      } catch (err) {
        console.error(`执行命令 ${commandName} 出错:`, err);
      }
    } else {
      this.bot.whisper(username, '> 未知指令');
    }
  }

  register(options) {
    this.commands.set(options.name, options);
    console.log(`[命令] 已注册: ${this.prefix}${options.name}`);
  }
}

// 重连参数
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 9999;
const NORMAL_RECONNECT_DELAY = 30000;
const FAST_RECONNECT_DELAY = 2000;

let bot; // 机器人实例
let cracking = false; // 标记是否正在尝试密码

function startBot() {
  console.log('正在连接服务器...');
  try {
    bot = mineflayer.createBot(config.bot);
  } catch (err) {
    console.error('创建机器人失败:', err);
    process.exit(1);
  }

  // 挂载命令管理器
  const commands = new CommandManager(bot, config.commandPrefix || '!');

  // 加载插件（只有一个密码尝试插件）
  const pluginPath = path.join(__dirname, 'plugins', 'password-cracker', 'index.js');
  if (fs.existsSync(pluginPath)) {
    try {
      const plugin = require(pluginPath);
      if (typeof plugin === 'function') {
        // 向插件传递 bot、commands、config 和 cracking 引用
        plugin({ bot, commands, config, crackingRef: (val) => cracking = val });
        console.log('[插件] 密码尝试插件已加载');
      }
    } catch (err) {
      console.error('[插件] 加载失败:', err);
    }
  } else {
    console.error('[插件] 未找到密码尝试插件');
    process.exit(1);
  }

  // 核心事件
  bot.on('login', () => {
    console.log(`机器人 ${bot.username} 登录成功`);
    reconnectAttempts = 0;
  });

  bot.on('kicked', (reason) => {
    console.error('被踢出:', reason);
    // 如果正在尝试密码，触发快速重连
    if (cracking) {
      bot.end('fast_reconnect');
    } else {
      bot.end('normal_reconnect');
    }
  });

  bot.on('error', (err) => console.error('错误:', err));

  bot.on('end', (reason) => {
    console.log(`连接断开，原因: ${reason}`);
    if (reason === 'fast_reconnect') {
      console.log(`快速重连 (${FAST_RECONNECT_DELAY/1000}秒后)...`);
      reconnectAttempts = 0;
      setTimeout(startBot, FAST_RECONNECT_DELAY);
    } else if (reason === 'normal_reconnect') {
      if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
        reconnectAttempts++;
        console.log(`普通重连 (${NORMAL_RECONNECT_DELAY/1000}秒后)...`);
        setTimeout(startBot, NORMAL_RECONNECT_DELAY);
      } else {
        console.error('重连次数过多，停止');
      }
    }
  });
}

startBot();