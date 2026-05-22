/* ===== List / Table View ===== */
var renderListView;

(function() {
  var pm = window.__PM;
  if (!pm) return;

  var filterGroup = '';
  var filterPriority = '';
  var searchText = '';

  function escapeHtml(s) {
    var d = document.createElement('div');
    d.textContent = String(s || '');
    return d.innerHTML;
  }

  renderListView = function() {
    var container = document.getElementById('listView');
    if (!container) return;

    var tasks = pm.tasks.slice();
    if (filterGroup) tasks = tasks.filter(function(t) { return t.groupId === filterGroup; });
    if (filterPriority) tasks = tasks.filter(function(t) { return t.priority === filterPriority; });
    if (searchText) {
      var lower = searchText.toLowerCase();
      tasks = tasks.filter(function(t) { return t.title.toLowerCase().indexOf(lower) !== -1; });
    }
    tasks.sort(function(a, b) { return a.order - b.order; });

    var groupOptions = '<option value="">全部分组</option>' +
      pm.groups.map(function(g) { return '<option value="' + g.id + '"' + (filterGroup === g.id ? ' selected' : '') + '>' + escapeHtml(g.name) + '</option>'; }).join('');
    var priorityOptions = '<option value="">全部优先级</option>' +
      ['high', 'medium', 'low'].map(function(p) {
        var label = { high: '高', medium: '中', low: '低' }[p];
        return '<option value="' + p + '"' + (filterPriority === p ? ' selected' : '') + '>' + label + '</option>';
      }).join('');

    var html =
      '<div class="list-toolbar">' +
        '<input type="text" class="search-box" id="listSearch" placeholder="搜索任务..." value="' + escapeHtml(searchText) + '">' +
        '<div class="filter-group">' +
          '<select id="listGroupFilter">' + groupOptions + '</select>' +
          '<select id="listPriorityFilter">' + priorityOptions + '</select>' +
          '<button class="btn btn-primary btn-sm" onclick="window._openCreateTask(\'\')">+ 新建任务</button>' +
        '</div>' +
      '</div>';

    if (tasks.length === 0) {
      html += '<div class="empty-state"><div class="icon">📋</div><p>暂无匹配的任务</p></div>';
    } else {
      html += '<table class="list-table"><thead><tr>' +
        '<th>任务</th><th>分组</th><th>优先级</th><th>负责人</th><th>截止日期</th><th>子任务</th>' +
      '</tr></thead><tbody>' +
      tasks.map(function(t) {
        var group = pm.groups.find(function(g) { return g.id === t.groupId; });
        var groupName = group ? group.name : '-';
        var priorityLabel = '';
        if (t.priority === 'high') priorityLabel = '<span class="tag tag-high">高</span>';
        else if (t.priority === 'medium') priorityLabel = '<span class="tag tag-medium">中</span>';
        else if (t.priority === 'low') priorityLabel = '<span class="tag tag-low">低</span>';

        var assigneeName = '';
        if (t.assignee) {
          var u = pm.allUsers.find(function(x) { return x.id === t.assignee; });
          assigneeName = u ? u.name : '-';
        }

        var dueDisplay = '';
        if (t.dueDate) {
          var due = new Date(t.dueDate);
          var now = new Date(); now.setHours(0,0,0,0);
          var isOver = due < now;
          dueDisplay = '<span class="tag ' + (isOver ? 'tag-overdue' : 'tag-date') + '">' + t.dueDate.slice(0, 10) + '</span>';
        }

        var stDone = 0, stTotal = (t.subtasks || []).length;
        if (stTotal > 0) stDone = t.subtasks.filter(function(s) { return s.completed; }).length;

        var prioDotCls = t.priority === 'high' ? 'high' : (t.priority === 'medium' ? 'medium' : 'low');
        return '<tr onclick="window._openTask(\'' + t.id + '\')">' +
          '<td><div class="task-title-cell"><span class="prio-dot ' + (t.priority !== 'none' ? prioDotCls : '') + '"></span>' + escapeHtml(t.title) + '</div></td>' +
          '<td><span style="font-size:13px;color:var(--text-secondary)">' + escapeHtml(groupName) + '</span></td>' +
          '<td>' + (priorityLabel || '-') + '</td>' +
          '<td><span style="font-size:13px">' + escapeHtml(assigneeName || '-') + '</span></td>' +
          '<td>' + (dueDisplay || '-') + '</td>' +
          '<td><span style="font-size:12px;color:var(--text-muted)">' + (stTotal > 0 ? stDone + '/' + stTotal : '-') + '</span></td>' +
        '</tr>';
      }).join('') +
      '</tbody></table>';
    }

    container.innerHTML = html;

    // Bind filters
    var searchEl = document.getElementById('listSearch');
    var groupEl = document.getElementById('listGroupFilter');
    var prioEl = document.getElementById('listPriorityFilter');

    if (searchEl) {
      searchEl.oninput = function() {
        searchText = this.value;
        renderListView();
      };
    }
    if (groupEl) {
      groupEl.onchange = function() {
        filterGroup = this.value;
        renderListView();
      };
    }
    if (prioEl) {
      prioEl.onchange = function() {
        filterPriority = this.value;
        renderListView();
      };
    }
  };
})();
