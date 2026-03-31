// autoSign.js (改进版)
const mineflayer = require('mineflayer');
const fs = require('fs');
const path = require('path');
const { SocksClient } = require('socks');

// ==================== 加载外部配置 ====================
const configPath = path.join(__dirname, 'config.json');
if (!fs.existsSync(configPath)) {
  console.error('未找到 config.json，请先在前端保存配置');
  process.exit(1);
}

let config = {};
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8')) || {};
} catch (err) {
  console.error('config.json 解析失败：', err);
  process.exit(1);
}

// 配置验证
if (!config.SERVER_HOST || !config.SERVER_PORT || !config.PASSWORD || !config.MAIN_ACCOUNT || !Array.isArray(config.accounts) || config.accounts.length === 0) {
  console.error('config.json 配置不完整，请检查 SERVER_HOST, SERVER_PORT, PASSWORD, MAIN_ACCOUNT, accounts');
  process.exit(1);
}

const SERVER_HOST = config.SERVER_HOST;
const SERVER_PORT = config.SERVER_PORT || 21874;
const PASSWORD = config.PASSWORD || '123456';
const MAIN_ACCOUNT = config.MAIN_ACCOUNT || 'Albert__Enstein';
const accounts = Array.isArray(config.accounts) ? config.accounts : [];
const proxies = Array.isArray(config.proxies) ? config.proxies : [];
const SIGN_CMD = '/psi signIn';
const REWARD_DELAY_MS = 1000;
const ACCOUNT_TIMEOUT_MS = 120000;
const MAX_RETRIES = config.MAX_RETRIES || 3;
const RETRY_DELAY_MS = config.RETRY_DELAY_MS || 5000;

// 槽位常量
const REGISTER_SLOT = 24;
const LOGIN_SLOT = 20;
const SIGN_BASE_SLOT = 9;

// 延迟常量
const REGISTER_DELAY = 1000;
const LOGIN_DELAY = 1500;
const CLOSE_DELAY = 2000;
const SPAWN_DELAY = 3000;
const SIGN_TIMEOUT = 15000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseRewardAmount(text) {
  if (!text) return null;
  const match = text.match(/([\d,]+(?:\.\d+)?)/);
  if (!match) return null;
  const normalized = match[1].replace(/,/g, '');
  const val = parseFloat(normalized);
  return Number.isFinite(val) ? val : null;
}

function safeString(str) {
  return String(str || '').trim();
}

function parseProxy(proxyStr) {
  if (!proxyStr) return null;
  const match = proxyStr.match(/^(socks5:\/\/|http:\/\/)?([^:]+):(\d+)$/);
  if (!match) return null;
  const type = match[1] === 'socks5://' ? 'socks5' : 'http';
  return { type, host: match[2], port: parseInt(match[3]) };
}

function handleRewards(bot, state, accountName, finish) {
  return (message) => {
    if (state.done) return;
    const text = safeString(message.toString());
    console.log(`[${accountName}] 收到消息: ${text}`);

    if (!state.isLoggedIn) return;

    const reward = parseRewardAmount(text);
    if (reward && reward > 0) {
      state.rewardAmounts.push(reward);
      const total = state.rewardAmounts.reduce((a, b) => a + b, 0);
      console.log(`[${accountName}] 检测到奖励金额 ${reward}，累计 ${total}`);

      if (state.rewardTimer) clearTimer(state.rewardTimer);

      const timer = setTimeout(() => {
        const totalAmount = state.rewardAmounts.reduce((a, b) => a + b, 0);
        if (totalAmount > 0) {
          const payCmd = `/pay ${MAIN_ACCOUNT} ${totalAmount.toFixed(2)}`;
          console.log(`[${accountName}] 奖励合计 ${totalAmount.toFixed(2)}，执行转账: ${payCmd}`);
          bot.chat(payCmd);
          const endTimer = setTimeout(() => finish(), CLOSE_DELAY);
          state.timers.add(endTimer);
        } else {
          finish();
        }
        state.rewardAmounts = [];
        state.rewardTimer = null;
      }, REWARD_DELAY_MS);

      state.rewardTimer = timer;
      state.timers.add(timer);
    }
  };
}

async function handleAccount(accountName, proxy = null, retryCount = 0) {
  console.log(`\n=== [${accountName}] 开始处理 (重试 ${retryCount}) ===`);

  return new Promise(async (resolve, reject) => {
    let state = {
      authType: null,
      signWindow: null,
      rewardAmounts: [],
      timers: new Set(),
      isLoggedIn: false,
      registerAttempts: 0,
      done: false,
    };

    const clearTimer = (timer) => {
      if (!timer) return;
      clearTimeout(timer);
      state.timers.delete(timer);
    };

    const clearAllTimers = () => {
      for (const t of Array.from(state.timers)) {
        clearTimeout(t);
      }
      state.timers.clear();
    };

    const finish = (err) => {
      if (state.done) return;
      state.done = true;
      clearAllTimers();

      try {
        if (bot && bot.connected) {
          bot.end();
        }
      } catch (errEnd) {
        console.warn(`[${accountName}] 关闭 bot 时出错:`, errEnd);
      }

      if (err && retryCount < MAX_RETRIES) {
        console.log(`[${accountName}] 任务失败，重试中 (${retryCount + 1}/${MAX_RETRIES})：`, err.message || err);
        setTimeout(() => {
          handleAccount(accountName, proxy, retryCount + 1).then(resolve).catch(reject);
        }, RETRY_DELAY_MS);
      } else {
        if (err) {
          console.error(`[${accountName}] 任务结束（失败）：`, err.message || err);
          reject(err);
        } else {
          console.log(`[${accountName}] 任务结束（成功）`);
          resolve();
        }
      }
    };

    const botOptions = {
      host: SERVER_HOST,
      port: SERVER_PORT,
      username: accountName,
      auth: 'offline',
      version: '1.20.1',
    };

    if (proxy) {
      const proxyInfo = parseProxy(proxy);
      if (proxyInfo) {
        if (proxyInfo.type === 'socks5') {
          try {
            const info = await SocksClient.createConnection({
              proxy: {
                host: proxyInfo.host,
                port: proxyInfo.port,
                type: 5,
              },
              command: 'connect',
              destination: {
                host: SERVER_HOST,
                port: SERVER_PORT,
              },
            });
            botOptions.agent = info.socket;
          } catch (err) {
            console.error(`[${accountName}] 代理连接失败:`, err);
            finish(err);
            return;
          }
        } else {
          // HTTP proxy, use http.Agent
          const http = require('http');
          botOptions.agent = new http.Agent({
            host: proxyInfo.host,
            port: proxyInfo.port,
          });
        }
        console.log(`[${accountName}] 使用代理: ${proxy}`);
      }
    }

    const bot = mineflayer.createBot(botOptions);

    bot.once('login', () => {
      console.log(`[${accountName}] 已连接到服务器`);
    });

    bot.on('message', handleRewards(bot, state, accountName, finish));

    const doRegister = (window) => {
      if (proxy) {
        // 如果已有代理，继续注册
        state.registerAttempts += 1;
        if (state.registerAttempts > 3) {
          finish(new Error('注册尝试次数过多')); return;
        }

        state.authType = 'register';
        console.log(`[${accountName}] [注册] 点击注册羊毛槽位 24`);
        try {
          bot.clickWindow(24, 0, 0);
        } catch (err) {
          console.error(`[${accountName}] 点击注册槽位失败:`, err);
        }

        const regTimer = setTimeout(() => {
          bot.chat(`/reg ${PASSWORD} ${PASSWORD}`);
          const loginTimer = setTimeout(() => {
            bot.chat(`/l ${PASSWORD}`);
            const closeTimer = setTimeout(() => {
              if (bot.currentWindow === window) {
                bot.closeWindow(window);
                console.log(`[${accountName}] 注册登录命令已发，关闭窗口`);
              }
            }, CLOSE_DELAY);
            state.timers.add(closeTimer);
          }, LOGIN_DELAY);
          state.timers.add(loginTimer);
        }, REGISTER_DELAY);
        state.timers.add(regTimer);
      } else {
        // 无代理，标记需要代理
        console.log(`[${accountName}] 检测到注册窗口，但无代理，标记需要切换IP`);
        finish(new Error('NEED_PROXY'));
      }
    };

    const doLogin = (window) => {
      state.authType = 'login';
      console.log(`[${accountName}] [登录] 点击登录羊毛槽位 20`);
      try {
        bot.clickWindow(20, 0, 0);
      } catch (err) {
        console.error(`[${accountName}] 点击登录槽位失败:`, err);
      }

      const loginTimer = setTimeout(() => {
        bot.chat(`/l ${PASSWORD}`);
        const closeTimer = setTimeout(() => {
          if (bot.currentWindow === window) {
            bot.closeWindow(window);
            console.log(`[${accountName}] 登录命令已发，关闭窗口`);
          }
        }, 2000);
        state.timers.add(closeTimer);
      }, 1000);
      state.timers.add(loginTimer);
    };

    const doSign = () => {
      if (state.done) return;
      console.log(`[${accountName}] 发送签到命令：${SIGN_CMD}`);
      bot.chat(SIGN_CMD);
      const timeout = setTimeout(() => {
        if (!state.signWindow && !state.done) {
          finish(new Error('签到箱子未打开'));
        }
      }, 15000);
      state.timers.add(timeout);
    };

    bot.on('windowOpen', (window) => {
      if (state.done) return;
      const title = window.title?.getText ? window.title.getText() : safeString(window.title);
      console.log(`[${accountName}] 打开窗口，标题: ${title}`);

      if (state.spawnTimer) {
        clearTimer(state.spawnTimer);
        state.spawnTimer = null;
      }

      if (title.includes('注册')) {
        doRegister(window);
        return;
      }

      if (title.includes('登录')) {
        doLogin(window);
        return;
      }

      if (title.includes('签到')) {
        state.signWindow = window;
        if (state.signWindowTimeout) clearTimer(state.signWindowTimeout);

        const today = new Date();
        const day = today.getDate();
        const targetSlot = 9 + (day - 1);

        console.log(`[${accountName}] [签到] 计算槽位 ${targetSlot} (第 ${day} 天)`);
        try {
          bot.clickWindow(targetSlot, 0, 0);
          console.log(`[${accountName}] 已点击签到槽位 ${targetSlot}`);
        } catch (err) {
          console.error(`[${accountName}] 点击签到槽位失败:`, err);
        }

        return;
      }

      // 其他窗口不处理
    });

    bot.on('windowClose', (window) => {
      if (state.done) return;
      const title = window.title?.getText ? window.title.getText() : safeString(window.title);
      console.log(`[${accountName}] 窗口关闭，标题: ${title}`);

      if (state.authType && (title.includes('注册') || title.includes('登录'))) {
        console.log(`[${accountName}] 认证窗口关闭，开始签到流程`);
        state.authType = null;
        doSign();
      }
    });

    bot.once('spawn', () => {
      if (state.done) return;
      console.log(`[${accountName}] 已进入世界`);
      state.isLoggedIn = true;

      const spawnTimer = setTimeout(() => {
        state.spawnTimer = null;
        if (!state.authType && !state.signWindow && !state.done) {
          console.log(`[${accountName}] 未出现认证/签到窗口，直接发送签到命令`);
          doSign();
        }
      }, 3000);
      state.spawnTimer = spawnTimer;
      state.timers.add(spawnTimer);
    });

    bot.on('error', (err) => {
      finish(err);
    });

    bot.on('kicked', (reason) => {
      finish(new Error(`Kicked: ${reason}`));
    });

    const timeout = setTimeout(() => {
      finish(new Error('处理超时'));
    }, ACCOUNT_TIMEOUT_MS);
    state.timers.add(timeout);
  });
}

// ---------- 主函数 ----------
async function main() {
  if (!accounts.length) {
    console.warn('accounts 列表为空，config.json 中未配置账号。');
    return;
  }

  console.log(`总共 ${accounts.length} 个账号，最大并发 ${MAX_CONCURRENT_ACCOUNTS} 个`);

  // 分批处理账号，默认无代理
  for (let i = 0; i < accounts.length; i += MAX_CONCURRENT_ACCOUNTS) {
    const batch = accounts.slice(i, i + MAX_CONCURRENT_ACCOUNTS);
    const proxyIndex = Math.floor(i / MAX_CONCURRENT_ACCOUNTS) % proxies.length;
    const proxy = null; // 默认无代理
    console.log(`\n--- 处理批次 ${Math.floor(i / MAX_CONCURRENT_ACCOUNTS) + 1}：${batch.join(', ')} (默认无代理) ---`);

    // 并发处理当前批次
    const results = await Promise.allSettled(batch.map(account => handleAccount(account, proxy)));

    // 处理结果
    const needProxyAccounts = [];
    results.forEach((result, idx) => {
      const account = batch[idx];
      if (result.status === 'fulfilled') {
        console.log(`[${account}] 批次内成功`);
      } else {
        if (result.reason.message === 'NEED_PROXY') {
          console.log(`[${account}] 需要代理，重试`);
          needProxyAccounts.push(account);
        } else {
          console.error(`[${account}] 批次内失败:`, result.reason.message || result.reason);
        }
      }
    });

    // 重试需要代理的账号
    if (needProxyAccounts.length > 0) {
      if (proxies.length > 0) {
        const proxy = proxies[proxyIndex % proxies.length];
        console.log(`重试需要代理的账号: ${needProxyAccounts.join(', ')} 使用代理 ${proxy}`);
        const retryResults = await Promise.allSettled(needProxyAccounts.map(account => handleAccount(account, proxy)));
        retryResults.forEach((result, idx) => {
          const account = needProxyAccounts[idx];
          if (result.status === 'fulfilled') {
            console.log(`[${account}] 重试成功`);
          } else {
            console.error(`[${account}] 重试失败:`, result.reason.message || result.reason);
          }
        });
      } else {
        console.log(`需要代理的账号: ${needProxyAccounts.join(', ')} 但无代理可用，跳过`);
      }
    }

    // 如果不是最后一批，等待批次间延迟
    if (i + MAX_CONCURRENT_ACCOUNTS < accounts.length) {
      console.log(`批次间等待 ${BATCH_DELAY_MS}ms...`);
      await wait(BATCH_DELAY_MS);
    }
  }

  console.log('\n所有账号处理完毕');
}

main().catch((err) => {
  console.error('主流程异常：', err);
});
