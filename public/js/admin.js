(function() {
  var form = document.getElementById('uploadForm');
  var titleInput = document.getElementById('title');
  var imagesInput = document.getElementById('images');
  var uploadArea = document.getElementById('uploadArea');
  var previewGrid = document.getElementById('previewGrid');
  var submitBtn = document.getElementById('submitBtn');
  var resetBtn = document.getElementById('resetBtn');
  var formMsg = document.getElementById('formMsg');
  var productList = document.getElementById('productList');
  var productCount = document.getElementById('productCount');

  // Store selected files
  var selectedFiles = [];

  // Multi-image selection
  imagesInput.addEventListener('change', function() {
    var newFiles = Array.from(this.files);

    // Check if adding these would exceed 10
    if (selectedFiles.length + newFiles.length > 10) {
      showFormMsg('最多只能上传 10 张图片', 'error');
      this.value = '';
      return;
    }

    // Check for duplicate names
    newFiles = newFiles.filter(function(f) {
      return !selectedFiles.some(function(s) { return s.name === f.name && s.size === f.size; });
    });

    // Check file sizes
    for (var i = 0; i < newFiles.length; i++) {
      if (newFiles[i].size > 5 * 1024 * 1024) {
        showFormMsg('“' + newFiles[i].name + '” 超过 5MB 限制', 'error');
        this.value = '';
        return;
      }
    }

    selectedFiles = selectedFiles.concat(newFiles);
    this.value = ''; // Reset input so same file can be re-selected
    renderPreviews();
    formMsg.textContent = '';
  });

  function renderPreviews() {
    previewGrid.innerHTML = '';

    if (selectedFiles.length > 0) {
      uploadArea.classList.add('has-preview');
    } else {
      uploadArea.classList.remove('has-preview');
    }

    selectedFiles.forEach(function(file, i) {
      (function(idx) {
        var reader = new FileReader();
        reader.onload = function(e) {
          var div = document.createElement('div');
          div.className = 'preview-item';
          div.innerHTML = '<img src="' + e.target.result + '" alt="">' +
            '<button class="remove-btn" data-idx="' + idx + '">&times;</button>';
          previewGrid.appendChild(div);

          // Remove button handler
          div.querySelector('.remove-btn').addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            selectedFiles.splice(idx, 1);
            renderPreviews();
          });
        };
        reader.readAsDataURL(file);
      })(i);
    });
  }

  // Reset form
  resetBtn.addEventListener('click', function() {
    titleInput.value = '';
    selectedFiles = [];
    previewGrid.innerHTML = '';
    uploadArea.classList.remove('has-preview');
    formMsg.textContent = '';
  });

  // Form message helper
  function showFormMsg(msg, type) {
    formMsg.textContent = msg;
    formMsg.className = 'form-msg ' + (type || '');
  }

  // Toast
  function showToast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function() { el.remove(); }, 3000);
  }

  // Submit form
  form.addEventListener('submit', async function(e) {
    e.preventDefault();

    var title = titleInput.value.trim();
    if (!title) {
      showFormMsg('请输入产品名称', 'error');
      return;
    }

    if (selectedFiles.length === 0) {
      showFormMsg('请至少选择一张图片', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = '上传中...';
    showFormMsg('', '');

    try {
      var formData = new FormData();
      formData.append('title', title);
      selectedFiles.forEach(function(f) {
        formData.append('images', f);
      });

      var result = await API.createProduct(formData);

      // Clear form
      titleInput.value = '';
      selectedFiles = [];
      previewGrid.innerHTML = '';
      uploadArea.classList.remove('has-preview');
      submitBtn.textContent = '上传产品';
      submitBtn.disabled = false;
      showFormMsg('上传成功!', 'success');
      showToast('产品已添加', 'success');

      // Prepend to list
      prependProductItem(result.product);
      updateCount();
    } catch (err) {
      console.error('Upload error:', err);
      submitBtn.disabled = false;
      submitBtn.textContent = '上传产品';
      showFormMsg(err.message || '上传失败，请检查网络连接', 'error');
    }
  });

  // Render product list
  function renderProductList(products) {
    productList.innerHTML = '';

    if (products.length === 0) {
      productList.innerHTML = '<div class="empty-state"><p>暂无已上传产品</p></div>';
      productCount.textContent = '';
      return;
    }

    productCount.textContent = '(共 ' + products.length + ' 个)';

    products.forEach(function(p) {
      productList.appendChild(createProductItem(p));
    });
  }

  // Get images from product (supports both old and new format)
  function getImages(p) {
    return p.images || (p.imageUrl ? [p.imageUrl] : []);
  }

  // Create a single product list item
  function createProductItem(p) {
    var imgs = getImages(p);
    var firstImg = imgs.length > 0 ? imgs[0] : '';
    var imgCount = imgs.length;

    var div = document.createElement('div');
    div.className = 'product-item';
    div.setAttribute('data-id', p.id);
    div.innerHTML =
      '<img class="thumb" src="' + escapeAttr(firstImg) + '" alt="' + escapeAttr(p.title) + '">' +
      '<div class="info">' +
        '<div class="title">' + escapeHtml(p.title) + ' <span style="color:var(--muted);font-size:12px">' + imgCount + '张图</span></div>' +
        '<div class="date">' + formatDate(p.createdAt) + '</div>' +
      '</div>' +
      '<button class="btn btn-danger btn-sm delete-btn">删除</button>';

    div.querySelector('.delete-btn').addEventListener('click', async function() {
      if (!confirm('确定要删除"' + p.title + '"吗？此操作不可恢复。')) return;

      var btn = this;
      btn.disabled = true;
      btn.textContent = '删除中...';

      try {
        await API.deleteProduct(p.id);
        div.remove();
        updateCount();
        showToast('已删除', 'success');

        if (productList.children.length === 0) {
          productList.innerHTML = '<div class="empty-state"><p>暂无已上传产品</p></div>';
          productCount.textContent = '';
        }
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '删除';
        alert(err.message);
      }
    });

    return div;
  }

  function prependProductItem(p) {
    var emptyEl = productList.querySelector('.empty-state');
    if (emptyEl) emptyEl.remove();

    productList.insertBefore(createProductItem(p), productList.firstChild);
  }

  function updateCount() {
    var items = productList.querySelectorAll('.product-item');
    productCount.textContent = items.length ? '(共 ' + items.length + ' 个)' : '';
  }

  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function escapeAttr(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function formatDate(iso) {
    var d = new Date(iso);
    var pad = function(n) { return n < 10 ? '0' + n : n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  // Load product list on page load
  (async function() {
    try {
      var data = await API.fetchProducts();
      renderProductList(data.products);
    } catch (err) {
      productList.innerHTML = '<div class="error-state"><p>加载失败，请刷新页面重试</p></div>';
    }
  })();
})();
