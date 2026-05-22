(function() {
  var grid = document.getElementById('projectGrid');
  var createModal = document.getElementById('createModal');
  var pjName = document.getElementById('pjName');
  var pjDesc = document.getElementById('pjDesc');
  var allUsers = [];

  function escapeHtml(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function initCreateBtn() {
    var btn = document.createElement('button');
    btn.className = 'btn btn-primary';
    btn.textContent = '+ 创建项目';
    btn.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:10;padding:12px 24px;border-radius:24px;box-shadow:0 4px 12px rgba(79,70,229,.3)';
    btn.onclick = function() {
      createModal.classList.add('show');
      pjName.focus();
    };
    document.body.appendChild(btn);
  }

  document.getElementById('cancelCreate').onclick = function() {
    createModal.classList.remove('show');
    pjName.value = '';
    pjDesc.value = '';
  };

  document.getElementById('confirmCreate').onclick = async function() {
    var name = pjName.value.trim();
    if (!name) return alert('请输入项目名称');
    try {
      this.disabled = true;
      this.textContent = '创建中...';
      var res = await PM_API.createProject({ name: name, description: pjDesc.value.trim() });
      render();
      createModal.classList.remove('show');
      pjName.value = '';
      pjDesc.value = '';
    } catch (e) { alert(e.message); }
    finally { this.disabled = false; this.textContent = '创建'; }
  };

  // Click overlay to close
  createModal.addEventListener('click', function(e) {
    if (e.target === createModal) {
      createModal.classList.remove('show');
    }
  });

  // Enter to submit
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && createModal.classList.contains('show')) {
      document.getElementById('confirmCreate').click();
    }
  });

  async function loadUsers() {
    try {
      var res = await PM_API.getUsers();
      allUsers = res.users;
    } catch (e) { allUsers = []; }
  }

  function getUserName(uid) {
    var u = allUsers.find(function(x) { return x.id === uid; });
    return u ? u.name : uid.slice(0, 6) + '...';
  }

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    var pad = function(n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  async function render() {
    try {
      var res = await PM_API.getProjects();
      var projects = res.projects;
      if (projects.length === 0) {
        grid.innerHTML = '<div class="blank-slate"><div class="icon">📋</div><p>暂无项目，点击右下角按钮创建</p></div>';
        return;
      }
      grid.innerHTML = projects.map(function(p) {
        var memStr = (p.members || []).slice(0, 3).map(getUserName).join(', ');
        if ((p.members || []).length > 3) memStr += ' +' + (p.members.length - 3);
        return '<div class="project-card" onclick="location.href=\'project.html?id=' + encodeURIComponent(p.id) + '\'">' +
          '<h3>' + escapeHtml(p.name) + '</h3>' +
          '<div class="desc">' + escapeHtml(p.description || '暂无描述') + '</div>' +
          '<div class="meta">' +
            '<span>📌 ' + (p.taskCount || 0) + ' 个任务</span>' +
            '<span>👥 ' + ((p.members || []).length || 0) + ' 人</span>' +
          '</div>' +
        '</div>';
      }).join('');
    } catch (e) {
      grid.innerHTML = '<div class="blank-slate"><p>' + e.message + '</p></div>';
    }
  }

  (async function init() {
    initCreateBtn();
    await loadUsers();
    render();
  })();
})();
