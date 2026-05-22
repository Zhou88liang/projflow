const API = {
  async fetchProducts() {
    let res;
    try {
      res = await fetch('/api/products');
    } catch (netErr) {
      throw new Error('网络连接失败，请确认服务器已启动');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.error || '请求失败');
    }
    return body;
  },

  async createProduct(formData) {
    let res;
    try {
      res = await fetch('/api/products', {
        method: 'POST',
        body: formData
      });
    } catch (netErr) {
      throw new Error('网络连接失败，请确认服务器已启动');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.error || '上传失败 (HTTP ' + res.status + ')');
    }
    return body;
  },

  async deleteProduct(id) {
    let res;
    try {
      res = await fetch('/api/products/' + id, {
        method: 'DELETE'
      });
    } catch (netErr) {
      throw new Error('网络连接失败，请确认服务器已启动');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.error || '删除失败 (HTTP ' + res.status + ')');
    }
    return body;
  }
};
