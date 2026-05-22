const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const DATA_DIR = path.join(__dirname, 'data');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PROJECTS_FILE = path.join(DATA_DIR, 'projects.json');
const TASKS_FILE = path.join(DATA_DIR, 'tasks.json');
const LARK_CONFIG_FILE = path.join(DATA_DIR, 'lark-config.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const PORT = process.env.PORT || 3000;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

// Ensure directories exist
function initDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR);
}

// Read products from JSON file
function readProducts() {
  try {
    if (!fs.existsSync(PRODUCTS_FILE)) {
      fs.writeFileSync(PRODUCTS_FILE, JSON.stringify({ products: [] }, null, 2));
      return [];
    }
    const raw = fs.readFileSync(PRODUCTS_FILE, 'utf-8');
    const data = JSON.parse(raw);
    return Array.isArray(data.products) ? data.products : [];
  } catch (err) {
    console.error('Failed to read products:', err.message);
    return [];
  }
}

// Write products to JSON file atomically
function writeProducts(products) {
  const tmp = PRODUCTS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ products }, null, 2));
  fs.renameSync(tmp, PRODUCTS_FILE);
}

// ============ PM Data Layer ============

function readJSON(file, key) {
  try {
    if (!fs.existsSync(file)) {
      var init = {};
      init[key] = [];
      fs.writeFileSync(file, JSON.stringify(init, null, 2));
      return [];
    }
    var raw = fs.readFileSync(file, 'utf-8');
    var data = JSON.parse(raw);
    return Array.isArray(data[key]) ? data[key] : [];
  } catch (e) {
    console.error('Failed to read ' + file + ':', e.message);
    return [];
  }
}

function writeJSON(file, key, arr) {
  var tmp = file + '.tmp';
  var obj = {};
  obj[key] = arr;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}

function readUsers() { return readJSON(USERS_FILE, 'users'); }
function writeUsers(u) { writeJSON(USERS_FILE, 'users', u); }
function readProjects() { return readJSON(PROJECTS_FILE, 'projects'); }
function writeProjects(p) { writeJSON(PROJECTS_FILE, 'projects', p); }
function readTasks() { return readJSON(TASKS_FILE, 'tasks'); }
function writeTasks(t) { writeJSON(TASKS_FILE, 'tasks', t); }

// Sanitize filename: replace non-alphanumeric (except . -) with underscore
function sanitizeFilename(name) {
  return name.replace(/[^a-zA-Z0-9.\-]/g, '_');
}

// Multer storage config
const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const base = sanitizeFilename(path.basename(file.originalname, ext));
    const filename = Date.now() + '-' + crypto.randomBytes(4).toString('hex') + '-' + base + ext;
    cb(null, filename);
  }
});

const fileFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('仅支持 JPG、PNG、GIF、WebP 格式的图片'));
  }
};

const upload = multer({ storage, fileFilter, limits: { fileSize: MAX_FILE_SIZE } });

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
// Also serve uploaded images
app.use('/uploads', express.static(UPLOADS_DIR));

// GET /api/products -- list all products (newest first)
app.get('/api/products', (req, res) => {
  try {
    const products = readProducts();
    products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({ products });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// POST /api/products -- create a product (supports multiple images)
app.post('/api/products', (req, res) => {
  upload.array('images', 10)(req, res, (err) => {
    try {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: '图片大小不能超过 5MB' });
          }
          if (err.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({ error: '最多只能上传 10 张图片' });
          }
          return res.status(400).json({ error: '文件上传失败' });
        }
        return res.status(400).json({ error: err.message });
      }

      const title = (req.body.title || '').trim();
      if (!title) {
        // Clean up uploaded files if title is missing
        if (req.files && req.files.length > 0) {
          req.files.forEach(f => { try { fs.unlinkSync(f.path); } catch (_) {} });
        }
        return res.status(400).json({ error: '请输入产品名称' });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: '请至少选择一张图片' });
      }

      const product = {
        id: crypto.randomUUID(),
        title,
        images: req.files.map(f => '/uploads/' + f.filename),
        createdAt: new Date().toISOString()
      };

      const products = readProducts();
      products.push(product);
      writeProducts(products);
      res.status(201).json({ product });
    } catch (e) {
      console.error('POST /api/products error:', e);
      res.status(500).json({ error: '服务器内部错误: ' + e.message });
    }
  });
});

// DELETE /api/products/:id -- delete a product
app.delete('/api/products/:id', (req, res) => {
  try {
    const products = readProducts();
    const index = products.findIndex(p => p.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: '产品不存在' });
    }

    const product = products[index];
    products.splice(index, 1);
    writeProducts(products);

    // Delete all image files
    const imageUrls = product.images || (product.imageUrl ? [product.imageUrl] : []);
    imageUrls.forEach(url => {
      const imagePath = path.join(__dirname, url);
      if (fs.existsSync(imagePath)) {
        try {
          fs.unlinkSync(imagePath);
        } catch (err) {
          console.warn('Failed to delete image file:', imagePath, err.message);
        }
      }
    });

    res.json({ message: '删除成功' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// ============ PM: Users API ============

app.get('/api/users', (req, res) => {
  try {
    res.json({ users: readUsers() });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/users', (req, res) => {
  try {
    var name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: '请输入用户名' });
    var users = readUsers();
    var user = {
      id: crypto.randomUUID(),
      name: name,
      avatar: req.body.avatar || '',
      email: (req.body.email || '').trim(),
      lark_open_id: (req.body.lark_open_id || '').trim(),
      lark_union_id: (req.body.lark_union_id || '').trim(),
      lark_tenant_key: (req.body.lark_tenant_key || '').trim(),
      createdAt: new Date().toISOString()
    };
    users.push(user);
    writeUsers(users);
    res.status(201).json({ user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/users/:id', (req, res) => {
  try {
    var users = readUsers();
    var idx = users.findIndex(u => u.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '用户不存在' });
    var u = users[idx];
    if (req.body.name !== undefined) u.name = req.body.name.trim();
    if (req.body.avatar !== undefined) u.avatar = req.body.avatar;
    if (req.body.email !== undefined) u.email = req.body.email.trim();
    if (req.body.lark_open_id !== undefined) u.lark_open_id = req.body.lark_open_id.trim();
    if (req.body.lark_union_id !== undefined) u.lark_union_id = req.body.lark_union_id.trim();
    if (req.body.lark_tenant_key !== undefined) u.lark_tenant_key = req.body.lark_tenant_key.trim();
    writeUsers(users);
    res.json({ user: u });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/users/:id', (req, res) => {
  try {
    var users = readUsers();
    var idx = users.findIndex(u => u.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '用户不存在' });
    users.splice(idx, 1);
    writeUsers(users);
    res.json({ message: '删除成功' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ PM: Projects API ============

app.get('/api/projects', (req, res) => {
  try {
    var projects = readProjects();
    // Attach task count to each project
    var tasks = readTasks();
    projects = projects.map(function(p) {
      var pTasks = tasks.filter(t => t.projectId === p.id);
      return Object.assign({}, p, { taskCount: pTasks.length });
    });
    res.json({ projects });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/projects', (req, res) => {
  try {
    var name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: '请输入项目名称' });
    var projects = readProjects();
    var project = {
      id: crypto.randomUUID(),
      name: name,
      description: (req.body.description || '').trim(),
      cover: req.body.cover || '',
      members: req.body.members || [],
      taskGroups: [
        { id: crypto.randomUUID(), name: '待处理', order: 0 },
        { id: crypto.randomUUID(), name: '进行中', order: 1 },
        { id: crypto.randomUUID(), name: '已完成', order: 2 }
      ],
      createdAt: new Date().toISOString()
    };
    projects.push(project);
    writeProjects(projects);
    res.status(201).json({ project });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/projects/:id', (req, res) => {
  try {
    var projects = readProjects();
    var idx = projects.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '项目不存在' });
    var p = projects[idx];
    if (req.body.name !== undefined) p.name = req.body.name.trim();
    if (req.body.description !== undefined) p.description = req.body.description.trim();
    if (req.body.cover !== undefined) p.cover = req.body.cover;
    writeProjects(projects);
    res.json({ project: p });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/projects/:id', (req, res) => {
  try {
    var projects = readProjects();
    var idx = projects.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '项目不存在' });
    projects.splice(idx, 1);
    writeProjects(projects);
    // Also delete all tasks belonging to this project
    var tasks = readTasks().filter(t => t.projectId !== req.params.id);
    writeTasks(tasks);
    res.json({ message: '删除成功' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Project members
app.post('/api/projects/:id/members', (req, res) => {
  try {
    var userId = (req.body.userId || '').trim();
    if (!userId) return res.status(400).json({ error: '请提供用户ID' });
    var projects = readProjects();
    var idx = projects.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '项目不存在' });
    if (projects[idx].members.includes(userId)) return res.status(400).json({ error: '用户已在项目中' });
    projects[idx].members.push(userId);
    writeProjects(projects);
    res.json({ project: projects[idx] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/projects/:id/members/:userId', (req, res) => {
  try {
    var projects = readProjects();
    var idx = projects.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '项目不存在' });
    var midx = projects[idx].members.indexOf(req.params.userId);
    if (midx === -1) return res.status(404).json({ error: '成员不存在' });
    projects[idx].members.splice(midx, 1);
    writeProjects(projects);
    res.json({ project: projects[idx] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ PM: Task Groups (Kanban columns) ============

app.get('/api/projects/:id/groups', (req, res) => {
  try {
    var projects = readProjects();
    var p = projects.find(p => p.id === req.params.id);
    if (!p) return res.status(404).json({ error: '项目不存在' });
    p.taskGroups.sort((a, b) => a.order - b.order);
    res.json({ groups: p.taskGroups });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/projects/:id/groups', (req, res) => {
  try {
    var name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: '请输入分组名称' });
    var projects = readProjects();
    var p = projects.find(p => p.id === req.params.id);
    if (!p) return res.status(404).json({ error: '项目不存在' });
    var maxOrder = p.taskGroups.reduce(function(m, g) { return Math.max(m, g.order); }, -1);
    var group = { id: crypto.randomUUID(), name: name, order: maxOrder + 1 };
    p.taskGroups.push(group);
    writeProjects(projects);
    res.status(201).json({ group });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/groups/:id', (req, res) => {
  try {
    var projects = readProjects();
    var found = null;
    for (var i = 0; i < projects.length; i++) {
      var g = projects[i].taskGroups.find(function(g2) { return g2.id === req.params.id; });
      if (g) { found = { project: projects[i], group: g }; break; }
    }
    if (!found) return res.status(404).json({ error: '分组不存在' });
    if (req.body.name !== undefined) found.group.name = req.body.name.trim();
    writeProjects(projects);
    res.json({ group: found.group });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/groups/:id', (req, res) => {
  try {
    var projects = readProjects();
    var found = false;
    for (var i = 0; i < projects.length; i++) {
      var p = projects[i];
      var gidx = p.taskGroups.findIndex(function(g) { return g.id === req.params.id; });
      if (gidx !== -1) {
        p.taskGroups.splice(gidx, 1);
        // Move tasks from deleted group to first group
        var tasks = readTasks();
        tasks.forEach(function(t) {
          if (t.groupId === req.params.id) t.groupId = p.taskGroups[0] ? p.taskGroups[0].id : '';
        });
        writeTasks(tasks);
        found = true;
        break;
      }
    }
    if (!found) return res.status(404).json({ error: '分组不存在' });
    writeProjects(projects);
    res.json({ message: '删除成功' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/groups/reorder', (req, res) => {
  try {
    var ids = req.body.ids;
    if (!Array.isArray(ids)) return res.status(400).json({ error: '请提供分组ID数组' });
    var projects = readProjects();
    for (var i = 0; i < projects.length; i++) {
      for (var j = 0; j < projects[i].taskGroups.length; j++) {
        var pos = ids.indexOf(projects[i].taskGroups[j].id);
        if (pos !== -1) projects[i].taskGroups[j].order = pos;
      }
    }
    writeProjects(projects);
    res.json({ message: '排序成功' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ PM: Tasks API ============

app.get('/api/projects/:id/tasks', (req, res) => {
  try {
    var tasks = readTasks().filter(function(t) { return t.projectId === req.params.id; });
    tasks.sort(function(a, b) { return a.order - b.order; });
    res.json({ tasks: tasks });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/projects/:id/tasks', (req, res) => {
  try {
    var title = (req.body.title || '').trim();
    if (!title) return res.status(400).json({ error: '请输入任务标题' });
    var projects = readProjects();
    var project = projects.find(function(p) { return p.id === req.params.id; });
    if (!project) return res.status(404).json({ error: '项目不存在' });
    var groupId = req.body.groupId || (project.taskGroups[0] ? project.taskGroups[0].id : '');
    var tasks = readTasks();
    var sameGroup = tasks.filter(function(t) { return t.groupId === groupId; });
    var maxOrder = sameGroup.reduce(function(m, t) { return Math.max(m, t.order); }, -1);
    var task = {
      id: crypto.randomUUID(),
      projectId: req.params.id,
      groupId: groupId,
      title: title,
      description: (req.body.description || '').trim(),
      assignee: req.body.assignee || '',
      priority: ['high', 'medium', 'low', 'none'].includes(req.body.priority) ? req.body.priority : 'none',
      dueDate: req.body.dueDate || '',
      subtasks: req.body.subtasks || [],
      order: maxOrder + 1,
      createdAt: new Date().toISOString()
    };
    tasks.push(task);
    writeTasks(tasks);
    res.status(201).json({ task: task });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/tasks/:id', (req, res) => {
  try {
    var tasks = readTasks();
    var idx = tasks.findIndex(function(t) { return t.id === req.params.id; });
    if (idx === -1) return res.status(404).json({ error: '任务不存在' });
    var t = tasks[idx];
    if (req.body.title !== undefined) t.title = req.body.title.trim();
    if (req.body.description !== undefined) t.description = req.body.description.trim();
    if (req.body.assignee !== undefined) t.assignee = req.body.assignee;
    if (req.body.priority !== undefined) t.priority = req.body.priority;
    if (req.body.dueDate !== undefined) t.dueDate = req.body.dueDate;
    if (req.body.subtasks !== undefined) t.subtasks = req.body.subtasks;
    writeTasks(tasks);
    res.json({ task: t });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/tasks/:id', (req, res) => {
  try {
    var tasks = readTasks();
    var idx = tasks.findIndex(function(t) { return t.id === req.params.id; });
    if (idx === -1) return res.status(404).json({ error: '任务不存在' });
    tasks.splice(idx, 1);
    writeTasks(tasks);
    res.json({ message: '删除成功' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/tasks/:id/move', (req, res) => {
  try {
    var taskId = req.params.id;
    var targetGroupId = (req.body.groupId || '').trim();
    if (!targetGroupId) return res.status(400).json({ error: '请提供目标分组ID' });
    var tasks = readTasks();
    var idx = tasks.findIndex(function(t) { return t.id === taskId; });
    if (idx === -1) return res.status(404).json({ error: '任务不存在' });
    tasks[idx].groupId = targetGroupId;
    // Place at end of target group
    var sameGroup = tasks.filter(function(t) { return t.groupId === targetGroupId; });
    tasks[idx].order = sameGroup.length;
    writeTasks(tasks);
    res.json({ task: tasks[idx] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/tasks/reorder', (req, res) => {
  try {
    var ids = req.body.ids;
    if (!Array.isArray(ids)) return res.status(400).json({ error: '请提供任务ID数组' });
    var tasks = readTasks();
    ids.forEach(function(id, i) {
      var t = tasks.find(function(t2) { return t2.id === id; });
      if (t) t.order = i;
    });
    writeTasks(tasks);
    res.json({ message: '排序成功' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ Lark Config ============

function readLarkConfig() {
  try {
    if (!fs.existsSync(LARK_CONFIG_FILE)) {
      var def = { webhook_url: '', bot_token: '', sync_enabled: false, last_sync: null };
      fs.writeFileSync(LARK_CONFIG_FILE, JSON.stringify(def, null, 2));
      return def;
    }
    return JSON.parse(fs.readFileSync(LARK_CONFIG_FILE, 'utf-8'));
  } catch (e) { return { webhook_url: '', bot_token: '', sync_enabled: false, last_sync: null }; }
}

function writeLarkConfig(cfg) {
  fs.writeFileSync(LARK_CONFIG_FILE, JSON.stringify(cfg, null, 2));
}

// ============ Dashboard Stats ============

app.get('/api/global-stats', function(req, res) {
  try {
    var projects = readProjects();
    var tasks = readTasks();
    var users = readUsers();
    var now = new Date();
    var recentDays = 7;
    var weekAgo = new Date(now.getTime() - recentDays * 24 * 60 * 60 * 1000);

    var totalTasks = tasks.length;
    var completedGroupIds = [];
    projects.forEach(function(p) {
      (p.taskGroups || []).forEach(function(g) {
        if (/完成|done|complete/i.test(g.name)) completedGroupIds.push(g.id);
      });
    });
    var doneTasks = tasks.filter(function(t) {
      return completedGroupIds.indexOf(t.groupId) !== -1;
    }).length;

    var recentTasks = tasks.filter(function(t) {
      return new Date(t.createdAt) >= weekAgo;
    }).length;

    var highPriority = tasks.filter(function(t) {
      return t.priority === 'high' && completedGroupIds.indexOf(t.groupId) === -1;
    }).length;

    res.json({
      stats: {
        totalProjects: projects.length,
        totalTasks: totalTasks,
        doneTasks: doneTasks,
        totalUsers: users.length,
        recentTasks: recentTasks,
        highPriority: highPriority,
        donePercent: totalTasks > 0 ? Math.round(doneTasks / totalTasks * 100) : 0
      }
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Project stats
app.get('/api/projects/:id/stats', function(req, res) {
  try {
    var projects = readProjects();
    var p = projects.find(function(p2) { return p2.id === req.params.id; });
    if (!p) return res.status(404).json({ error: '项目不存在' });
    var tasks = readTasks().filter(function(t) { return t.projectId === p.id; });
    var completedGroupIds = [];
    (p.taskGroups || []).forEach(function(g) {
      if (/完成|done|complete/i.test(g.name)) completedGroupIds.push(g.id);
    });
    var done = tasks.filter(function(t) { return completedGroupIds.indexOf(t.groupId) !== -1; }).length;
    res.json({
      stats: {
        totalTasks: tasks.length,
        doneTasks: done,
        members: (p.members || []).length,
        groups: (p.taskGroups || []).length,
        donePercent: tasks.length > 0 ? Math.round(done / tasks.length * 100) : 0,
        highPriority: tasks.filter(function(t) { return t.priority === 'high'; }).length
      }
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ Lark Config API ============

app.get('/api/lark/config', function(req, res) {
  try { res.json(readLarkConfig()); } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/lark/config', function(req, res) {
  try {
    var cfg = readLarkConfig();
    if (req.body.webhook_url !== undefined) cfg.webhook_url = req.body.webhook_url.trim();
    if (req.body.bot_token !== undefined) cfg.bot_token = req.body.bot_token.trim();
    if (req.body.sync_enabled !== undefined) cfg.sync_enabled = !!req.body.sync_enabled;
    writeLarkConfig(cfg);
    res.json(cfg);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/lark/sync-users', function(req, res) {
  try {
    var cfg = readLarkConfig();
    cfg.last_sync = new Date().toISOString();
    writeLarkConfig(cfg);
    // In production, this would call Feishu API to fetch users
    // For now it merely updates the sync timestamp
    res.json({ message: 'sync triggered', last_sync: cfg.last_sync });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ PM: Lark (飞书) Webhook Endpoints ============

// Receive user sync from 飞书
app.post('/api/lark/user-sync', (req, res) => {
  try {
    var larkUser = req.body;
    if (!larkUser.open_id) return res.status(400).json({ error: '缺少 open_id' });
    var users = readUsers();
    var exist = users.find(function(u) { return u.lark_open_id === larkUser.open_id; });
    if (exist) {
      exist.name = larkUser.name || exist.name;
      exist.avatar = larkUser.avatar_url || exist.avatar;
      exist.email = larkUser.email || exist.email;
      exist.lark_union_id = larkUser.union_id || exist.lark_union_id;
      exist.lark_tenant_key = larkUser.tenant_key || exist.lark_tenant_key;
    } else {
      users.push({
        id: crypto.randomUUID(),
        name: larkUser.name || '飞书用户',
        avatar: larkUser.avatar_url || '',
        email: larkUser.email || '',
        lark_open_id: larkUser.open_id,
        lark_union_id: larkUser.union_id || '',
        lark_tenant_key: larkUser.tenant_key || '',
        createdAt: new Date().toISOString()
      });
    }
    writeUsers(users);
    res.json({ message: 'sync ok' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Task notification to 飞书 (placeholder)
app.post('/api/lark/task-notify', (req, res) => {
  try {
    var _a = req.body, taskId = _a.taskId, userIds = _a.userIds, action = _a.action;
    console.log('[Lark] Task notify - taskId:', taskId, 'users:', userIds, 'action:', action);
    // TODO: Call 飞书 message API to send notifications
    res.json({ message: 'notify received (placeholder)' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Start server
initDirs();
app.listen(PORT, () => {
  console.log('Server running at http://localhost:' + PORT);
  console.log('Admin page:    http://localhost:' + PORT + '/admin.html');
  console.log('PM Projects:   http://localhost:' + PORT + '/pm/index.html');
});
