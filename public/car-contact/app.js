(function () {
  const $ = (s) => document.querySelector(s);
  const setupMode = $("#setup-mode");
  const displayMode = $("#display-mode");
  const phoneInput = $("#phone-input");
  const genBtn = $("#gen-btn");
  const printBtn = $("#print-btn");
  const previewBox = $("#preview-box");
  const qrcodePreview = $("#qrcode-preview");
  const phoneDisplay = $("#phone-display");
  const callBtn = $("#call-btn");
  const toast = $("#error-toast");

  let qrInstance = null;

  // ====== 工具函数 ======
  function b64Encode(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }

  function b64Decode(str) {
    try {
      return decodeURIComponent(escape(atob(str)));
    } catch {
      return "";
    }
  }

  function showToast(msg, duration = 2000) {
    toast.textContent = msg;
    toast.classList.remove("hidden");
    setTimeout(() => toast.classList.add("hidden"), duration);
  }

  function isValidPhone(phone) {
    return /^1[3-9]\d{9}$/.test(phone);
  }

  function formatPhone(phone) {
    return phone.replace(/(\d{3})(\d{4})(\d{4})/, "$1 $2 $3");
  }

  // ====== 生成二维码 ======
  function generateQR(phone) {
    qrcodePreview.innerHTML = "";
    const encoded = b64Encode(phone);
    const url = window.location.origin + window.location.pathname + "?p=" + encoded;
    qrInstance = new QRCode(qrcodePreview, {
      text: url,
      width: 180,
      height: 180,
      colorDark: "#333333",
      colorLight: "#ffffff00",
      correctLevel: QRCode.CorrectLevel.M,
    });
  }

  // ====== 显示模式：扫码人看到的 ======
  function showDisplayMode(phone) {
    setupMode.classList.add("hidden");
    displayMode.classList.remove("hidden");

    const formatted = formatPhone(phone);
    phoneDisplay.textContent = formatted;
    callBtn.href = "tel:" + phone;

    // 点击拨打按钮时短暂提示
    callBtn.addEventListener("click", function () {
      showToast("正在为您转接车主...", 1500);
    });
  }

  // ====== 设置模式：车主配置 ======
  function showSetupMode() {
    displayMode.classList.add("hidden");
    setupMode.classList.remove("hidden");
  }

  // ====== 事件绑定 ======
  phoneInput.addEventListener("input", function () {
    // 只允许数字
    this.value = this.value.replace(/\D/g, "").slice(0, 11);

    if (isValidPhone(this.value)) {
      this.classList.remove("error");
      genBtn.disabled = false;
    } else {
      genBtn.disabled = this.value.length > 0;
      if (this.value.length === 11) {
        this.classList.add("error");
      } else {
        this.classList.remove("error");
      }
    }
  });

  genBtn.addEventListener("click", function () {
    const phone = phoneInput.value.trim();
    if (!isValidPhone(phone)) {
      showToast("请输入正确的 11 位手机号");
      return;
    }

    previewBox.classList.add("active");
    printBtn.classList.remove("hidden");
    generateQR(phone);
  });

  printBtn.addEventListener("click", function () {
    window.print();
  });

  // ====== 初始化 ======
  function init() {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get("p");

    if (encoded) {
      const phone = b64Decode(encoded);
      if (isValidPhone(phone)) {
        showDisplayMode(phone);
        return;
      }
    }

    showSetupMode();
  }

  init();
})();
