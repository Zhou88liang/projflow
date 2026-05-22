(function() {
  var allUsers = [];
  var allProjects = [];
  var currentLarkConfig = {};

  // Elements
  var statsRow = document.getElementById('statsRow');
  var projectGrid = document.getElementById('projectGrid');
  var createModal = document.getElementById('createModal');
  var larkModal = document.getElementById('larkModal');

  function escapeHtml(s) {
    var d = document.createElement('div');
    d.textContent = String(s || '');
    return d.innerHTML;
  }

  // ===== Sidebar mobile toggle =====
  document.getElementById('menuToggle').onclick = function() {
    document.getElementById('sidebar').classList.toggle('open');
  };

  // ===== Load & Render Stats =====
  async function loadStats() {
    try {
      var res = await PM_API.getGlobalStats();
      var s = res.stats;
      statsRow.innerHTML =
        '<div class="stat-card">' +
          '<div class="stat-icon blue">📁</div>' +
          '<div class="stat-info"><div class="stat-value">' + s.totalProjects + '</div><div class="stat-label">项目总数</div></div>' +
        '</div>' +
        '<div class="stat-card">' +
          '<div class="stat-icon purple">📋</div>' +
          '<div class="stat-info"><div class="stat-value">' + s.totalTasks + '</div><div class="stat-label">全部任务</div></div>' +
        '</div>' +
        '<div class="stat-card">' +
          '<div class="stat-icon green">✅</div>' +
          '<div class="stat-info"><div class="stat-value">' + s.donePercent + '%</div><div class="stat-label">完成率</div></div>' +
        '</div>' +
        '<div class="stat-card">' +
          '<div class="stat-icon orange">🔥</div>' +
          '<div class="stat-info"><div class="stat-value">' + s.highPriority + '</div><div class="stat-label">高优先级任务</div></div>' +
        '</div>' +
        '<div class="stat-card">' +
          '<div class="stat-icon blue">👥</div>' +
          '<div class="stat-info"><div class="stat-value">' + s.totalUsers + '</div><div class="stat-label">团队成员</div></div>' +
        '</div>';
    } catch (e) {
      statsRow.innerHTML = '<div style="color:var(--text-muted)">加载统计失败</div>';
    }
  }

  // ===== Load & Render Projects =====
  async function loadProjects() {
    try {
      var res = await PM_API.getProjects();
      allProjects = res.projects;
      renderProjects();
    } catch (e) {
      projectGrid.innerHTML = '<div class="empty-state"><p>加载失败: ' + escapeHtml(e.message) + '</p></div>';
    }
  }

  function getCoverClass(index) { return 'c' + (index % 5); }

  function getUserName(uid) {
    var u = allUsers.find(function(x) { return x.id === uid; });
    return u ? u.name : '';
  }

  function getDonePercent(project) {
    if (!project.taskCount) return 0;
    // Count done tasks in "已完成" groups
    var doneGroups = (project.taskGroups || []).filter(function(g) {
      return /完成|done|complete/i.test(g.name);
    });
    // We don't have per-project task details here, so we approximate from project stats
    return 0; // Will be updated when we have stats endpoint per project
  }

  function renderProjects() {
    if (allProjects.length === 0) {
      projectGrid.innerHTML = '<div class="empty-state"><div class="icon">📋</div><p>还没有项目，点击右下角 + 按钮创建第一个项目</p></div>';
      return;
    }

    // We need to get stats for each project. Start rendering immediately, then update.
    projectGrid.innerHTML = allProjects.map(function(p, i) {
      var mems = (p.members || []).slice(0, 4);
      var avatarHtml = mems.map(function(uid) {
        var name = getUserName(uid);
        return '<div class="avatar-sm" title="' + escapeHtml(name) + '">' + (name ? name.charAt(0).toUpperCase() : '?') + '</div>';
      }).join('');
      if ((p.members || []).length > 4) {
        avatarHtml += '<div class="avatar-sm" style="background:#e5e7eb;color:#6b7280">+' + (p.members.length - 4) + '</div>';
      }

      return '<div class="project-card" data-pid="' + p.id + '" onclick="window._goProject(\'' + p.id + '\')">' +
        '<div class="card-cover ' + getCoverClass(i) + '"></div>' +
        '<div class="card-body">' +
          '<h3>' + escapeHtml(p.name) + '</h3>' +
          '<div class="desc">' + escapeHtml(p.description || '暂无描述') + '</div>' +
          '<div class="card-footer">' +
            '<div class="progress-wrap">' +
              '<div class="progress-bar"><div class="fill" style="width:' + (p._donePercent || 0) + '%" data-pid="' + p.id + '"></div></div>' +
              '<span class="progress-text" data-pid="' + p.id + '">' + (p.taskCount || 0) + '个任务</span>' +
            '</div>' +
            '<div class="members-avatars">' + (avatarHtml || '<span style="font-size:11px">无成员</span>') + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    // Load per-project stats async
    allProjects.forEach(function(p) {
      loadProjectStats(p.id);
    });
  }

  async function loadProjectStats(pid) {
    try {
      var res = await PM_API.getProjectStats(pid);
      var s = res.stats;
      var fill = document.querySelector('.fill[data-pid="' + pid + '"]');
      var text = document.querySelector('.progress-text[data-pid="' + pid + '"]');
      if (fill) fill.style.width = s.donePercent + '%';
      if (text) text.textContent = s.doneTasks + '/' + s.totalTasks + ' 任务';
    } catch (e) { /* ignore */ }
  }

  window._goProject = function(pid) {
    location.href = 'project.html?id=' + encodeURIComponent(pid);
  };

  // ===== Create Project =====
  function openCreateModal() {
    createModal.classList.add('show');
    document.getElementById('pjName').focus();
  }

  document.getElementById('fabBtn').onclick = openCreateModal;
  document.getElementById('headerCreateBtn').onclick = openCreateModal;

  document.getElementById('cancelCreate').onclick = function() {
    createModal.classList.remove('show');
    document.getElementById('pjName').value = '';
    document.getElementById('pjDesc').value = '';
  };

  createModal.addEventListener('click', function(e) {
    if (e.target === createModal) {
      createModal.classList.remove('show');
      document.getElementById('pjName').value = '';
      document.getElementById('pjDesc').value = '';
    }
  });

  document.getElementById('confirmCreate').onclick = async function() {
    var name = document.getElementById('pjName').value.trim();
    if (!name) { alert('请输入项目名称'); return; }
    try {
      this.disabled = true;
      this.textContent = '创建中...';
      await PM_API.createProject({
        name: name,
        description: document.getElementById('pjDesc').value.trim()
      });
      createModal.classList.remove('show');
      document.getElementById('pjName').value = '';
      document.getElementById('pjDesc').value = '';
      showToast('项目创建成功', 'success');
      await Promise.all([loadProjects(), loadStats()]);
    } catch (e) { showToast(e.message, 'error'); }
    finally { this.disabled = false; this.textContent = '创建项目'; }
  };

  document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && createModal.classList.contains('show')) {
      document.getElementById('confirmCreate').click();
    }
  });

  // ===== Lark Modal =====
  document.getElementById('navLark').onclick = function(e) {
    e.preventDefault();
    openLarkModal();
  };

  function openLarkModal() {
    larkModal.classList.add('show');
    document.getElementById('larkWebhook').value = currentLarkConfig.webhook_url || '';
    document.getElementById('larkToken').value = currentLarkConfig.bot_token || '';
    document.getElementById('larkSyncEnabled').checked = currentLarkConfig.sync_enabled || false;
    var syncInfo = document.getElementById('larkSyncInfo');
    if (currentLarkConfig.last_sync) {
      syncInfo.innerHTML = '最近同步: ' + new Date(currentLarkConfig.last_sync).toLocaleString('zh-CN');
    } else {
      syncInfo.innerHTML = '尚未同步';
    }
  }

  document.getElementById('cancelLark').onclick = function() {
    larkModal.classList.remove('show');
  };

  larkModal.addEventListener('click', function(e) {
    if (e.target === larkModal) larkModal.classList.remove('show');
  });

  document.getElementById('saveLark').onclick = async function() {
    try {
      var data = {
        webhook_url: document.getElementById('larkWebhook').value.trim(),
        bot_token: document.getElementById('larkToken').value.trim(),
        sync_enabled: document.getElementById('larkSyncEnabled').checked
      };
      await PM_API.updateLarkConfig(data);
      currentLarkConfig = data;
      currentLarkConfig.last_sync = currentLarkConfig.last_sync;
      showToast('飞书配置已保存', 'success');
      larkModal.classList.remove('show');
    } catch (e) { showToast(e.message, 'error'); }
  };

  document.getElementById('larkSyncNow').onclick = async function() {
    try {
      var res = await PM_API.syncLarkUsers();
      showToast('同步完成: ' + res.last_sync, 'success');
      // Reload lark config
      var cfg = await PM_API.getLarkConfig();
      currentLarkConfig = cfg;
      document.getElementById('larkSyncInfo').innerHTML = '最近同步: ' + new Date(cfg.last_sync).toLocaleString('zh-CN');
    } catch (e) { showToast('同步失败: ' + e.message, 'error'); }
  };

  async function loadLarkConfig() {
    try {
      currentLarkConfig = await PM_API.getLarkConfig();
    } catch (e) { /* defaults */ }
  }

  // ===== Toast =====
  function showToast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'success');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function() { el.remove(); }, 2500);
  }

  // ===== Init =====
  (async function init() {
    try {
      await Promise.all([
        loadStats(),
        loadProjects(),
        loadLarkConfig(),
        (async function() {
          var r = await PM_API.getUsers();
          allUsers = (r && r.users) ? r.users : [];
        })()
      ]);
    } catch (e) {
      console.error('Init error:', e);
    }
  })();
})();
