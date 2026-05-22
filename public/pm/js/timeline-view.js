/* ===== Timeline / Gantt View ===== */
var renderTimeline;

(function() {
  var pm = window.__PM;
  if (!pm) return;

  function escapeHtml(s) {
    var d = document.createElement('div');
    d.textContent = String(s || '');
    return d.innerHTML;
  }

  renderTimeline = function() {
    var container = document.getElementById('timelineView');
    if (!container) return;

    // Only show tasks that have due dates
    var datedTasks = pm.tasks.filter(function(t) { return !!t.dueDate; });

    if (datedTasks.length === 0) {
      container.innerHTML = '<div class="empty-state"><div class="icon">📅</div><p>没有带截止日期的任务。为任务设置日期后即可在时间线中查看。</p></div>';
      return;
    }

    // Determine date range: from earliest due date to latest due date
    var dates = datedTasks.map(function(t) { return new Date(t.dueDate); });
    var minDate = new Date(Math.min.apply(null, dates));
    var maxDate = new Date(Math.max.apply(null, dates));

    // Extend range by a few weeks on each side
    minDate.setDate(minDate.getDate() - 7);
    maxDate.setDate(maxDate.getDate() + 14);

    // Round to start of month for min
    var startMonth = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    var endMonth = new Date(maxDate.getFullYear(), maxDate.getMonth() + 1, 0);

    // Generate month columns
    var months = [];
    var cursor = new Date(startMonth);
    while (cursor <= endMonth) {
      months.push({
        year: cursor.getFullYear(),
        month: cursor.getMonth() + 1,
        label: cursor.getFullYear() + '年' + (cursor.getMonth() + 1) + '月',
        days: new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }

    var cellWidth = 120; // px per month
    var totalWidth = months.length * cellWidth;
    var totalDays = Math.round((endMonth - startMonth) / (1000 * 60 * 60 * 24));

    // Sort tasks by due date
    datedTasks.sort(function(a, b) { return new Date(a.dueDate) - new Date(b.dueDate); });

    // Generate month headers
    var headerHtml = '<div class="timeline-header">' +
      '<div class="tl-label">任务</div>' +
      '<div class="tl-months">' +
        months.map(function(m) {
          return '<div class="tl-month" style="min-width:' + cellWidth + 'px">' + m.label + '</div>';
        }).join('') +
      '</div>' +
    '</div>';

    // Today marker
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var todayOffset = 0;
    if (today >= startMonth && today <= endMonth) {
      var dayDiff = Math.round((today - startMonth) / (1000 * 60 * 60 * 24));
      todayOffset = (dayDiff / totalDays) * totalWidth;
    }

    // Generate rows
    var rowsHtml = datedTasks.map(function(t, idx) {
      var dueDate = new Date(t.dueDate);
      var dayDiff = Math.round((dueDate - startMonth) / (1000 * 60 * 60 * 24));
      var leftPercent = Math.max(0, Math.min(100, (dayDiff / totalDays) * 100));

      var group = pm.groups.find(function(g) { return g.id === t.groupId; });
      var groupName = group ? group.name : '';

      // Check if it's in a "completed" group
      var isDone = /完成|done|complete/i.test(groupName);

      // Width of bar: roughly 5 days
      var barWidthPercent = Math.max(2, (5 / totalDays) * 100);

      var colorClass = 'c' + (idx % 4);
      if (isDone) colorClass = 'c2'; // green for done

      return '<div class="timeline-row">' +
        '<div class="tl-task-name" title="' + escapeHtml(t.title) + '">' + escapeHtml(t.title) + '</div>' +
        '<div class="tl-bars" style="min-width:' + totalWidth + 'px;position:relative">' +
          months.map(function() { return '<div class="tl-cell" style="min-width:' + cellWidth + 'px"></div>'; }).join('') +
          (todayOffset > 0 ? '<div class="timeline-today" style="left:' + todayOffset + 'px"></div>' : '') +
          '<div class="timeline-bar ' + colorClass + '" ' +
            'style="left:' + leftPercent + '%;width:' + barWidthPercent + '%;" ' +
            'onclick="window._openTask(\'' + t.id + '\')" ' +
            'title="' + escapeHtml(t.title) + ' -- ' + t.dueDate.slice(0, 10) + '">' +
            escapeHtml(t.dueDate.slice(5, 10)) +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    container.innerHTML = headerHtml + '<div class="timeline-rows">' + rowsHtml + '</div>';
  };
})();
