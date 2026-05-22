/* ===== Kanban View ===== */
var renderKanban, draggedTaskId;

(function() {
  var pm = window.__PM;
  if (!pm) return;

  function escapeHtml(s) {
    var d = document.createElement('div');
    d.textContent = String(s || '');
    return d.innerHTML;
  }

  renderKanban = function() {
    var groups = pm.groups.slice().sort(function(a, b) { return a.order - b.order; });
    var container = document.getElementById('kanban');
    if (!container) return;

    var html = groups.map(function(g) {
      var groupTasks = pm.tasks.filter(function(t) { return t.groupId === g.id; });
      groupTasks.sort(function(a, b) { return a.order - b.order; });

      var cards = groupTasks.map(renderCard).join('');

      return '<div class="kanban-col" data-group-id="' + g.id + '">' +
        '<div class="kanban-col-header">' +
          '<span>' + escapeHtml(g.name) + '</span>' +
          '<span class="count">' + groupTasks.length + '</span>' +
        '</div>' +
        '<div class="kanban-tasks" data-group-id="' + g.id + '">' +
          cards +
        '</div>' +
        '<div class="kanban-add">' +
          '<button onclick="window._openCreateTask(\'' + g.id + '\')">+ 添加任务</button>' +
        '</div>' +
      '</div>';
    }).join('');

    container.innerHTML = html;

    // Drag & Drop
    document.querySelectorAll('.task-card').forEach(function(card) {
      card.setAttribute('draggable', 'true');
      card.ondragstart = function(e) {
        draggedTaskId = this.getAttribute('data-task-id');
        this.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      };
      card.ondragend = function() { this.classList.remove('dragging'); };
    });

    document.querySelectorAll('.kanban-tasks').forEach(function(col) {
      col.ondragover = function(e) { e.preventDefault(); this.classList.add('drag-over'); };
      col.ondragleave = function() { this.classList.remove('drag-over'); };
      col.ondrop = async function(e) {
        e.preventDefault();
        this.classList.remove('drag-over');
        var gid = this.getAttribute('data-group-id');
        if (!draggedTaskId || !gid) return;
        try {
          await PM_API.moveTask(draggedTaskId, gid);
          await window.refreshTasks();
          window.updateMiniStats();
          renderKanban();
        } catch (e) { showToast(e.message, 'error'); }
      };
    });
  };

  function renderCard(t) {
    var cls = '';
    if (t.priority === 'high') cls = ' priority-high';
    else if (t.priority === 'medium') cls = ' priority-medium';

    var priorityBadge = '';
    if (t.priority === 'high') priorityBadge = '<span class="tag tag-high">高</span>';
    else if (t.priority === 'medium') priorityBadge = '<span class="tag tag-medium">中</span>';
    else if (t.priority === 'low') priorityBadge = '<span class="tag tag-low">低</span>';

    var dateBadge = '';
    if (t.dueDate) {
      var due = new Date(t.dueDate);
      var now = new Date();
      now.setHours(0,0,0,0);
      var isOverdue = due < now;
      var label = t.dueDate.slice(0, 10);
      dateBadge = '<span class="tag ' + (isOverdue ? 'tag-overdue' : 'tag-date') + '">' + (isOverdue ? '⚠ ' : '📅 ') + label + '</span>';
    }

    var assigneeName = '';
    if (t.assignee) {
      var u = pm.allUsers.find(function(x) { return x.id === t.assignee; });
      assigneeName = u ? u.name : '';
    }

    var stDone = 0, stTotal = (t.subtasks || []).length;
    if (stTotal > 0) stDone = t.subtasks.filter(function(s) { return s.completed; }).length;

    return '<div class="task-card' + cls + '" data-task-id="' + t.id + '" onclick="window._openTask(\'' + t.id + '\')">' +
      '<div class="task-title">' + escapeHtml(t.title) + '</div>' +
      (stTotal > 0 ? '<div style="font-size:11px;color:var(--text-muted);margin-bottom:4px">' +
        (stDone === stTotal ? '✅ ' : '') + stDone + '/' + stTotal + '</div>' : '') +
      '<div class="task-info">' +
        priorityBadge + dateBadge +
        (assigneeName ? '<span style="font-size:11px">👤 ' + escapeHtml(assigneeName) + '</span>' : '') +
      '</div>' +
    '</div>';
  }

  function showToast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'success');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function() { el.remove(); }, 2500);
  }
})();
