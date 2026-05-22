/* ===== Project Core - shared state, tabs, settings, members ===== */
(function() {
  var params = new URLSearchParams(location.search);
  var projectId = params.get('id');
  if (!projectId) { document.body.innerHTML = '<p style="padding:40px;text-align:center">缺少项目ID</p>'; return; }

  // Global state
  window.__PM = {
    projectId: projectId,
    project: null,
    groups: [],
    tasks: [],
    allUsers: [],
    projectUsers: []
  };

  var pm = window.__PM;

  function escapeHtml(s) {
    var d = document.createElement('div');
    d.textContent = String(s || '');
    return d.innerHTML;
  }

  // ===== Sidebar =====
  document.getElementById('menuToggle').onclick = function() {
    document.getElementById('sidebar').classList.toggle('open');
  };
  document.getElementById('navBack').onclick = function(e) {
    e.preventDefault();
    location.href = 'index.html';
  };

  // ===== Tab Switching =====
  var currentTab = 'kanban';
  document.getElementById('tabs').addEventListener('click', function(e) {
    var tab = e.target.closest('.tab-item');
    if (!tab) return;
    var tabName = tab.getAttribute('data-tab');
    switchTab(tabName);
  });

  function switchTab(name) {
    currentTab = name;
    document.querySelectorAll('.tab-item').forEach(function(t) { t.classList.remove('active'); });
    var targetTab = document.querySelector('.tab-item[data-tab="' + name + '"]');
    if (targetTab) targetTab.classList.add('active');

    document.querySelectorAll('.view-panel').forEach(function(p) { p.classList.remove('active'); });
    var panel = document.getElementById('panel-' + name);
    if (panel) panel.classList.add('active');

    // Trigger view render
    if (name === 'kanban') { if (typeof renderKanban === 'function') renderKanban(); }
    else if (name === 'list') { if (typeof renderListView === 'function') renderListView(); }
    else if (name === 'timeline') { if (typeof renderTimeline === 'function') renderTimeline(); }
    else if (name === 'members') renderMembersPanel();
    else if (name === 'settings') renderSettingsPanel();
  }

  window.switchTab = switchTab;

  // ===== Mini Stats =====
  function updateMiniStats() {
    var tasks = pm.tasks;
    var completedIds = [];
    (pm.project.taskGroups || []).forEach(function(g) {
      if (/完成|done|complete/i.test(g.name)) completedIds.push(g.id);
    });
    var done = tasks.filter(function(t) { return completedIds.indexOf(t.groupId) !== -1; }).length;
    var high = tasks.filter(function(t) { return t.priority === 'high'; }).length;
    document.getElementById('msTotal').textContent = tasks.length;
    document.getElementById('msDone').textContent = done;
    document.getElementById('msMembers').textContent = (pm.project.members || []).length;
    document.getElementById('msHigh').textContent = high;
  }

  // ===== Data Loading =====
  async function loadAll() {
    try {
      var pRes = await PM_API.getProjects();
      pm.project = pRes.projects.find(function(p) { return p.id === projectId; });
      if (!pm.project) { document.body.innerHTML = '<p style="padding:40px;text-align:center">项目不存在</p>'; return; }

      document.getElementById('pjNameBreadcrumb').textContent = pm.project.name;
      document.title = pm.project.name + ' - 项目管理';

      // Load tasks & users in parallel
      var results = await Promise.all([
        PM_API.getTasks(projectId),
        PM_API.getUsers()
      ]);

      pm.tasks = results[0].tasks;
      pm.allUsers = results[1].users || [];
      pm.groups = pm.project.taskGroups || [];
      pm.projectUsers = pm.allUsers.filter(function(u) {
        return (pm.project.members || []).indexOf(u.id) !== -1;
      });

      updateMiniStats();
      renderKanban(); // Initial view
    } catch (e) {
      document.getElementById('kanban').innerHTML = '<div class="empty-state"><p>加载失败: ' + escapeHtml(e.message) + '</p></div>';
    }
  }

  // ===== Task Detail Panel =====
  var detailPanel = document.getElementById('detailPanel');
  var detailBackdrop = document.getElementById('detailBackdrop');
  var detailBody = document.getElementById('detailBody');
  var detailActions = document.getElementById('detailActions');
  var editingTaskId = null;

  function closeDetail() {
    detailPanel.classList.remove('open');
    detailBackdrop.classList.remove('show');
    editingTaskId = null;
  }

  document.getElementById('closeDetail').onclick = closeDetail;
  detailBackdrop.onclick = closeDetail;

  function openDetail(task) {
    editingTaskId = task.id;
    detailBody.innerHTML = '';
    detailActions.innerHTML = '';

    var assignHtml = '<option value="">未分配</option>' +
      pm.allUsers.map(function(u) {
        return '<option value="' + u.id + '"' + (task.assignee === u.id ? ' selected' : '') + '>' + escapeHtml(u.name) + '</option>';
      }).join('');

    var prios = [
      { v: 'none', t: '无优先级' },
      { v: 'low', t: '低' },
      { v: 'medium', t: '中' },
      { v: 'high', t: '高' }
    ];

    detailBody.appendChild(fieldEl('任务标题', '<input type="text" id="editTitle" value="' + escapeHtml(task.title) + '">'));
    detailBody.appendChild(fieldEl('描述', '<textarea id="editDesc">' + escapeHtml(task.description || '') + '</textarea>'));
    detailBody.appendChild(fieldEl('负责人', '<select id="editAssignee">' + assignHtml + '</select>'));
    detailBody.appendChild(fieldEl('优先级', '<select id="editPriority">' +
      prios.map(function(o) { return '<option value="' + o.v + '"' + (task.priority === o.v ? ' selected' : '') + '>' + o.t + '</option>'; }).join('') +
      '</select>'));
    detailBody.appendChild(fieldEl('截止日期', '<input type="date" id="editDueDate" value="' + (task.dueDate ? task.dueDate.slice(0, 10) : '') + '">'));

    // Subtasks
    var stList = (task.subtasks || []).map(function(s, i) {
      return '<div class="subtask-row"><input type="checkbox" ' + (s.completed ? 'checked' : '') + ' data-sidx="' + i + '"><span class="st-title">' + escapeHtml(s.title) + '</span><button class="st-del" data-sidx="' + i + '">&times;</button></div>';
    }).join('');
    detailBody.appendChild(fieldEl('子任务',
      '<div class="subtask-list" id="subtaskList">' + stList + '</div>' +
      '<div class="subtask-add"><input type="text" id="newSubtask" placeholder="添加子任务"><button class="btn btn-primary btn-sm" id="addSubtaskBtn">+</button></div>'
    ));

    detailActions.innerHTML =
      '<button class="btn btn-primary" id="saveTaskBtn">保存</button>' +
      '<button class="btn btn-danger-outline" id="deleteTaskBtn">删除任务</button>';

    bindSubtaskEvents(task);
    document.getElementById('saveTaskBtn').onclick = function() { saveTaskDetail(task); };
    document.getElementById('deleteTaskBtn').onclick = function() { deleteTaskDetail(task); };

    detailPanel.classList.add('open');
    detailBackdrop.classList.add('show');
  }

  function fieldEl(label, html) {
    var d = document.createElement('div');
    d.className = 'field';
    d.innerHTML = '<label>' + label + '</label>' + html;
    return d;
  }

  function bindSubtaskEvents(task) {
    var list = document.getElementById('subtaskList');
    if (!list) return;
    list.querySelectorAll('input[type=checkbox]').forEach(function(cb) {
      cb.onchange = function() {
        var i = parseInt(this.getAttribute('data-sidx'));
        if (!task.subtasks[i]) return;
        task.subtasks[i].completed = this.checked;
        quickUpdate(task.id, { subtasks: task.subtasks });
      };
    });
    list.querySelectorAll('.st-del').forEach(function(btn) {
      btn.onclick = function() {
        var i = parseInt(this.getAttribute('data-sidx'));
        if (!task.subtasks || !task.subtasks[i]) return;
        task.subtasks.splice(i, 1);
        quickUpdate(task.id, { subtasks: task.subtasks });
        openDetail(task);
      };
    });
    document.getElementById('addSubtaskBtn').onclick = function() {
      var inp = document.getElementById('newSubtask');
      var val = inp.value.trim();
      if (!val) return;
      task.subtasks = task.subtasks || [];
      task.subtasks.push({ id: crypto.randomUUID(), title: val, completed: false });
      quickUpdate(task.id, { subtasks: task.subtasks });
      inp.value = '';
      openDetail(task);
    };
  }

  async function quickUpdate(tid, fields) {
    try {
      await PM_API.updateTask(tid, fields);
      await refreshTasks();
      updateMiniStats();
      refreshCurrentView();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function saveTaskDetail(task) {
    var title = document.getElementById('editTitle').value.trim();
    if (!title) { showToast('标题不能为空', 'error'); return; }
    try {
      await PM_API.updateTask(task.id, {
        title: title,
        description: document.getElementById('editDesc').value.trim(),
        assignee: document.getElementById('editAssignee').value,
        priority: document.getElementById('editPriority').value,
        dueDate: document.getElementById('editDueDate').value
      });
      showToast('任务已更新', 'success');
      closeDetail();
      await refreshTasks();
      updateMiniStats();
      refreshCurrentView();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function deleteTaskDetail(task) {
    if (!confirm('确定要删除 "' + task.title + '" 吗？此操作不可撤销。')) return;
    try {
      await PM_API.deleteTask(task.id);
      showToast('任务已删除', 'success');
      closeDetail();
      await refreshTasks();
      updateMiniStats();
      refreshCurrentView();
    } catch (e) { showToast(e.message, 'error'); }
  }

  window._openTask = function(taskId) {
    var t = pm.tasks.find(function(x) { return x.id === taskId; });
    if (t) openDetail(t);
  };

  // ===== Create Task Modal =====
  var ctm = document.getElementById('createTaskModal');
  window._openCreateTask = function(groupId) {
    document.getElementById('ctGroupId').value = groupId || '';
    document.getElementById('ctTitle').value = '';
    document.getElementById('ctDesc').value = '';
    document.getElementById('ctPriority').value = 'none';
    document.getElementById('ctDueDate').value = '';
    var sel = document.getElementById('ctAssignee');
    sel.innerHTML = '<option value="">未分配</option>' +
      pm.allUsers.map(function(u) { return '<option value="' + u.id + '">' + escapeHtml(u.name) + '</option>'; }).join('');
    ctm.classList.add('show');
    document.getElementById('ctTitle').focus();
  };

  document.getElementById('cancelCreateTask').onclick = function() { ctm.classList.remove('show'); };
  ctm.addEventListener('click', function(e) { if (e.target === ctm) ctm.classList.remove('show'); });

  document.getElementById('confirmCreateTask').onclick = async function() {
    var title = document.getElementById('ctTitle').value.trim();
    if (!title) { showToast('请输入任务标题', 'error'); return; }
    try {
      this.disabled = true;
      await PM_API.createTask(projectId, {
        title: title,
        description: document.getElementById('ctDesc').value.trim(),
        groupId: document.getElementById('ctGroupId').value || (pm.groups[0] ? pm.groups[0].id : ''),
        priority: document.getElementById('ctPriority').value,
        assignee: document.getElementById('ctAssignee').value,
        dueDate: document.getElementById('ctDueDate').value
      });
      ctm.classList.remove('show');
      showToast('任务已创建', 'success');
      await refreshTasks();
      updateMiniStats();
      refreshCurrentView();
    } catch (e) { showToast(e.message, 'error'); }
    finally { this.disabled = false; }
  };

  // ===== Members Panel =====
  function renderMembersPanel() {
    var container = document.getElementById('membersView');
    var members = pm.project.members || [];
    if (members.length === 0) {
      container.innerHTML = '<div class="empty-state"><div class="icon">👥</div><p>暂无成员，添加团队成员协作</p></div>';
    } else {
      var rows = members.map(function(uid) {
        var u = pm.allUsers.find(function(x) { return x.id === uid; });
        var name = u ? u.name : uid.slice(0, 8) + '...';
        var email = u ? (u.email || '') : '';
        return '<div class="member-row">' +
          '<div class="mem-info">' +
            '<div class="avatar-sm" style="width:34px;height:34px;font-size:14px;">' + (name.charAt(0).toUpperCase()) + '</div>' +
            '<div><div class="mem-name">' + escapeHtml(name) + '</div><div class="mem-email">' + escapeHtml(email) + '</div></div>' +
          '</div>' +
          '<button class="btn btn-ghost btn-sm" onclick="window._removeMember(\'' + uid + '\')">移除</button>' +
        '</div>';
      }).join('');
      container.innerHTML = '<div class="member-list">' + rows + '</div>';
    }

    // Add member form
    var availableUsers = pm.allUsers.filter(function(u) {
      return members.indexOf(u.id) === -1;
    });
    if (availableUsers.length > 0) {
      var opts = availableUsers.map(function(u) {
        return '<option value="' + u.id + '">' + escapeHtml(u.name) + (u.email ? ' (' + escapeHtml(u.email) + ')' : '') + '</option>';
      }).join('');
      container.innerHTML += '<div class="member-add">' +
        '<select id="addMemberSelect" style="flex:1;padding:9px 12px;border:1px solid var(--border);border-radius:6px;font-size:14px;">' + opts + '</select>' +
        '<button class="btn btn-primary btn-sm" id="addMemberBtn">添加成员</button>' +
      '</div>';

      document.getElementById('addMemberBtn').onclick = async function() {
        var uid = document.getElementById('addMemberSelect').value;
        try {
          await PM_API.addMember(projectId, uid);
          showToast('成员已添加', 'success');
          pm.project.members.push(uid);
          pm.projectUsers = pm.allUsers.filter(function(u) { return pm.project.members.indexOf(u.id) !== -1; });
          updateMiniStats();
          renderMembersPanel();
        } catch (e) { showToast(e.message, 'error'); }
      };
    }
  }

  window._removeMember = async function(uid) {
    try {
      await PM_API.removeMember(projectId, uid);
      showToast('成员已移除', 'success');
      var idx = pm.project.members.indexOf(uid);
      if (idx !== -1) pm.project.members.splice(idx, 1);
      pm.projectUsers = pm.allUsers.filter(function(u) { return pm.project.members.indexOf(u.id) !== -1; });
      updateMiniStats();
      renderMembersPanel();
    } catch (e) { showToast(e.message, 'error'); }
  };

  // ===== Settings Panel =====
  function renderSettingsPanel() {
    var container = document.getElementById('settingsView');
    var p = pm.project;
    var groupList = (p.taskGroups || []).slice().sort(function(a, b) { return a.order - b.order; });

    var groupRows = groupList.map(function(g, i) {
      return '<div class="group-row">' +
        '<span class="group-name">' + escapeHtml(g.name) + '</span>' +
        '<button class="group-del" data-gid="' + g.id + '" title="删除分组">&times;</button>' +
      '</div>';
    }).join('');

    container.innerHTML =
      '<div class="settings-card">' +
        '<h3>项目信息</h3>' +
        '<div class="form-row"><label>项目名称</label><input type="text" id="setName" value="' + escapeHtml(p.name) + '"></div>' +
        '<div class="form-row"><label>项目描述</label><textarea id="setDesc">' + escapeHtml(p.description || '') + '</textarea></div>' +
        '<button class="btn btn-primary btn-sm" id="saveProjectInfo">保存</button>' +
      '</div>' +

      '<div class="settings-card">' +
        '<h3>任务分组管理</h3>' +
        '<div class="group-list" id="groupList">' + (groupRows || '<div style="color:var(--text-muted);font-size:13px;">暂无分组</div>') + '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<input type="text" id="newGroupName" placeholder="新分组名称" style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:6px;font-size:14px;">' +
          '<button class="btn btn-outline btn-sm" id="addGroupBtn">+ 添加分组</button>' +
        '</div>' +
        '<div class="hint">默认分组：待处理、进行中、已完成。任务完成后可拖入"已完成"分组。</div>' +
      '</div>' +

      '<div class="settings-card danger-zone">' +
        '<h3>危险操作</h3>' +
        '<p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px;">删除项目将同时删除所有任务数据，不可恢复。</p>' +
        '<button class="btn btn-danger-outline btn-sm" id="deleteProjectBtn">删除项目</button>' +
      '</div>';

    // Bind settings events
    document.getElementById('saveProjectInfo').onclick = async function() {
      var name = document.getElementById('setName').value.trim();
      if (!name) { showToast('项目名称不能为空', 'error'); return; }
      try {
        var res = await PM_API.updateProject(projectId, {
          name: name,
          description: document.getElementById('setDesc').value.trim()
        });
        pm.project.name = res.project.name;
        pm.project.description = res.project.description;
        document.getElementById('pjNameBreadcrumb').textContent = res.project.name;
        document.title = res.project.name + ' - 项目管理';
        showToast('项目信息已更新', 'success');
      } catch (e) { showToast(e.message, 'error'); }
    };

    document.getElementById('addGroupBtn').onclick = async function() {
      var name = document.getElementById('newGroupName').value.trim();
      if (!name) { showToast('请输入分组名称', 'error'); return; }
      try {
        await PM_API.createGroup(projectId, name);
        document.getElementById('newGroupName').value = '';
        showToast('分组已添加', 'success');
        // Reload project to get updated groups
        var pRes = await PM_API.getProjects();
        var updated = pRes.projects.find(function(p2) { return p2.id === projectId; });
        if (updated) { pm.project = updated; pm.groups = updated.taskGroups || []; }
        renderSettingsPanel();
      } catch (e) { showToast(e.message, 'error'); }
    };

    document.getElementById('deleteProjectBtn').onclick = function() {
      document.getElementById('deleteProjectModal').classList.add('show');
    };

    // Group delete buttons
    document.querySelectorAll('.group-del').forEach(function(btn) {
      btn.onclick = async function() {
        var gid = this.getAttribute('data-gid');
        if (!confirm('删除此分组后，其中的任务将移至第一个分组。确定删除？')) return;
        try {
          await PM_API.deleteGroup(gid);
          showToast('分组已删除', 'success');
          var pRes = await PM_API.getProjects();
          var updated = pRes.projects.find(function(p2) { return p2.id === projectId; });
          if (updated) { pm.project = updated; pm.groups = updated.taskGroups || []; }
          await refreshTasks();
          renderSettingsPanel();
        } catch (e) { showToast(e.message, 'error'); }
      };
    });
  }

  // ===== Delete Project Modal =====
  var dpm = document.getElementById('deleteProjectModal');
  document.getElementById('cancelDeleteProject').onclick = function() { dpm.classList.remove('show'); };
  dpm.addEventListener('click', function(e) { if (e.target === dpm) dpm.classList.remove('show'); });
  document.getElementById('confirmDeleteProject').onclick = async function() {
    try {
      await PM_API.deleteProject(projectId);
      showToast('项目已删除', 'success');
      setTimeout(function() { location.href = 'index.html'; }, 800);
    } catch (e) { showToast(e.message, 'error'); dpm.classList.remove('show'); }
  };

  // ===== Helpers =====
  async function refreshTasks() {
    try {
      var res = await PM_API.getTasks(projectId);
      pm.tasks = res.tasks;
    } catch (e) { /* keep current */ }
  }

  function refreshCurrentView() {
    if (currentTab === 'kanban' && typeof renderKanban === 'function') renderKanban();
    else if (currentTab === 'list' && typeof renderListView === 'function') renderListView();
    else if (currentTab === 'timeline' && typeof renderTimeline === 'function') renderTimeline();
  }

  window.refreshTasks = refreshTasks;
  window.refreshCurrentView = refreshCurrentView;
  window.openDetail = openDetail;
  window.updateMiniStats = updateMiniStats;

  function showToast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'success');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function() { el.remove(); }, 2500);
  }

  // ===== Init =====
  loadAll();
})();
