const express = require('express');
const { exec, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const app = express();
const port = 3000;

app.use(express.json());
app.use(express.static(__dirname));

// CORS 中间件
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  next();
});

// WebSocket 服务器
const wss = new WebSocket.Server({ port: 3001 });
let clients = [];

wss.on('connection', (ws) => {
  clients.push(ws);
  ws.on('close', () => {
    clients = clients.filter(client => client !== ws);
  });
});

// 广播日志到所有客户端
function broadcastLog(message) {
  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// 获取配置
app.get('/config', (req, res) => {
  const configPath = path.join(__dirname, 'config.json');
  if (fs.existsSync(configPath)) {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    res.json(config);
  } else {
    res.json({});
  }
});

// 保存配置
app.post('/config', (req, res) => {
  const configPath = path.join(__dirname, 'config.json');
  fs.writeFileSync(configPath, JSON.stringify(req.body, null, 2));
  res.json({ status: 'ok' });
});

// 运行脚本（非阻塞，流式输出）
let currentProcess = null;
app.post('/run', (req, res) => {
  if (currentProcess) {
    return res.status(400).json({ error: '脚本已在运行中' });
  }
  const configPath = path.join(__dirname, 'config.json');
  if (!fs.existsSync(configPath)) {
    return res.status(400).json({ error: '请先保存配置' });
  }
  // 启动 ae.js，继承环境变量
  currentProcess = spawn('node', ['ae.js'], {
    cwd: __dirname,
    env: process.env
  });
  res.json({ status: 'started' });

  // 实时广播日志到 WebSocket 客户端
  currentProcess.stdout.on('data', (data) => {
    const message = data.toString();
    broadcastLog(message);
  });
  currentProcess.stderr.on('data', (data) => {
    const message = data.toString();
    broadcastLog(message);
  });
  currentProcess.on('close', (code) => {
    broadcastLog(`脚本结束，退出码: ${code}\n`);
    currentProcess = null;
  });
});

// 停止脚本
app.post('/stop', (req, res) => {
  if (currentProcess) {
    currentProcess.kill();
    broadcastLog('脚本已停止\n');
    currentProcess = null;
    res.json({ status: 'stopped' });
  } else {
    res.status(400).json({ error: '没有正在运行的脚本' });
  }
});

app.listen(port, () => {
  console.log(`配置界面已启动: http://localhost:${port}`);
});