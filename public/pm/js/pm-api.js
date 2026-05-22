var PM_API = {
  _fetch: async function(url, opts) {
    var res;
    try { res = await fetch(url, opts); } catch (e) {
      throw new Error('网络连接失败，请确认服务器已启动');
    }
    var body = await res.json().catch(function() { return {}; });
    if (!res.ok) throw new Error(body.error || '请求失败 (HTTP ' + res.status + ')');
    return body;
  },

  // Users
  getUsers: function() { return this._fetch('/api/users'); },
  createUser: function(data) { return this._fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
  updateUser: function(id, data) { return this._fetch('/api/users/' + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
  deleteUser: function(id) { return this._fetch('/api/users/' + id, { method: 'DELETE' }); },

  // Projects
  getProjects: function() { return this._fetch('/api/projects'); },
  createProject: function(data) { return this._fetch('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
  updateProject: function(id, data) { return this._fetch('/api/projects/' + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
  deleteProject: function(id) { return this._fetch('/api/projects/' + id, { method: 'DELETE' }); },
  addMember: function(pid, userId) { return this._fetch('/api/projects/' + pid + '/members', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: userId }) }); },
  removeMember: function(pid, userId) { return this._fetch('/api/projects/' + pid + '/members/' + userId, { method: 'DELETE' }); },

  // Groups
  getGroups: function(pid) { return this._fetch('/api/projects/' + pid + '/groups'); },
  createGroup: function(pid, name) { return this._fetch('/api/projects/' + pid + '/groups', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name }) }); },
  updateGroup: function(gid, data) { return this._fetch('/api/groups/' + gid, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
  deleteGroup: function(gid) { return this._fetch('/api/groups/' + gid, { method: 'DELETE' }); },

  // Tasks
  getTasks: function(pid) { return this._fetch('/api/projects/' + pid + '/tasks'); },
  createTask: function(pid, data) { return this._fetch('/api/projects/' + pid + '/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
  updateTask: function(tid, data) { return this._fetch('/api/tasks/' + tid, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
  deleteTask: function(tid) { return this._fetch('/api/tasks/' + tid, { method: 'DELETE' }); },
  moveTask: function(tid, groupId) { return this._fetch('/api/tasks/' + tid + '/move', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ groupId: groupId }) }); },
  reorderTasks: function(ids) { return this._fetch('/api/tasks/reorder', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ids }) }); },

  // Stats
  getGlobalStats: function() { return this._fetch('/api/global-stats'); },
  getProjectStats: function(pid) { return this._fetch('/api/projects/' + pid + '/stats'); },

  // Lark
  getLarkConfig: function() { return this._fetch('/api/lark/config'); },
  updateLarkConfig: function(data) { return this._fetch('/api/lark/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
  syncLarkUsers: function() { return this._fetch('/api/lark/sync-users', { method: 'POST' }); },
  syncLarkUser: function(userData) { return this._fetch('/api/lark/user-sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(userData) }); }
};
