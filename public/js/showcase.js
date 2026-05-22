(function() {
  const app = document.getElementById('app');
  const loading = document.getElementById('loading');

  let products = [];
  let carouselIndex = 0;
  let carouselTimer = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchCurrentX = 0;

  // Normalize product images: support both old (imageUrl) and new (images) format
  function getImages(p) {
    return p.images || (p.imageUrl ? [p.imageUrl] : []);
  }

  // ====== Utility ======
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
  function escapeAttr(str) {
    return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ====== Loading / Empty / Error ======
  function showEmpty() {
    app.innerHTML = '<div class="empty-state"><div class="icon">\uD83D\uDCE6</div><p>\u6682\u65E0\u4EA7\u54C1</p></div>';
  }

  function showError(msg) {
    app.innerHTML = '<div class="error-state"><p>' + msg + '</p><button class="btn btn-sm" onclick="location.reload()">\u91CD\u65B0\u52A0\u8F7D</button></div>';
  }

  // ====== Carousel ======
  const carouselWrap = document.getElementById('carousel');
  const carouselDots = document.getElementById('carouselDots');
  let carouselTrack = null;

  function buildCarousel() {
    // Collect one image from each product
    const slides = [];
    products.forEach(function(p) {
      var imgs = getImages(p);
      if (imgs.length > 0) {
        slides.push({ imageUrl: imgs[0], title: p.title });
      }
    });

    if (slides.length === 0) {
      carouselWrap.innerHTML = '<div class="carousel-empty">\u6682\u65E0\u4EA7\u54C1\u56FE</div>';
      carouselDots.innerHTML = '';
      return;
    }

    var trackHtml = slides.map(function(s) {
      return '<div class="carousel-slide"><img src="' + escapeAttr(s.imageUrl) + '" alt="' + escapeAttr(s.title) + '"><div class="slide-title">' + escapeHtml(s.title) + '</div></div>';
    }).join('');

    carouselWrap.innerHTML = '<div class="carousel-track" id="carouselTrack">' + trackHtml + '</div>';
    carouselTrack = document.getElementById('carouselTrack');
    carouselIndex = 0;
    updateCarousel();

    // Dots
    var dotsHtml = '';
    for (var i = 0; i < slides.length; i++) {
      dotsHtml += '<span class="carousel-dot' + (i === 0 ? ' active' : '') + '" data-index="' + i + '"></span>';
    }
    carouselDots.innerHTML = dotsHtml;

    // Events
    carouselDots.querySelectorAll('.carousel-dot').forEach(function(dot) {
      dot.addEventListener('click', function() {
        goToSlide(parseInt(this.getAttribute('data-index')));
      });
    });

    // Touch events for carousel
    carouselWrap.addEventListener('touchstart', handleCarouselTouchStart, { passive: true });
    carouselWrap.addEventListener('touchmove', handleCarouselTouchMove, { passive: true });
    carouselWrap.addEventListener('touchend', handleCarouselTouchEnd);

    // Auto play
    startAutoPlay();
  }

  function updateCarousel() {
    if (!carouselTrack) return;
    carouselTrack.style.transform = 'translateX(-' + (carouselIndex * 100) + '%)';
    // Update dots
    carouselDots.querySelectorAll('.carousel-dot').forEach(function(d, i) {
      d.classList.toggle('active', i === carouselIndex);
    });
  }

  function goToSlide(index) {
    if (!carouselTrack) return;
    var slides = carouselTrack.querySelectorAll('.carousel-slide');
    if (slides.length === 0) return;
    carouselIndex = ((index % slides.length) + slides.length) % slides.length;
    updateCarousel();
    resetAutoPlay();
  }

  function startAutoPlay() {
    stopAutoPlay();
    carouselTimer = setInterval(function() {
      if (!carouselTrack) return;
      var slides = carouselTrack.querySelectorAll('.carousel-slide');
      if (slides.length === 0) return;
      carouselIndex = (carouselIndex + 1) % slides.length;
      updateCarousel();
    }, 3000);
  }

  function stopAutoPlay() {
    if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; }
  }

  function resetAutoPlay() {
    stopAutoPlay();
    startAutoPlay();
  }

  function handleCarouselTouchStart(e) {
    stopAutoPlay();
    touchStartX = e.touches[0].clientX;
  }

  function handleCarouselTouchMove(e) {
    if (touchStartX === 0 || !carouselTrack) return;
    touchCurrentX = e.touches[0].clientX;
    var diff = touchCurrentX - touchStartX;
    var pct = -(carouselIndex * 100) + (diff / carouselWrap.offsetWidth * 100);
    carouselTrack.style.transition = 'none';
    carouselTrack.style.transform = 'translateX(' + pct + '%)';
  }

  function handleCarouselTouchEnd() {
    if (!carouselTrack) return;
    carouselTrack.style.transition = 'transform 0.4s ease';
    var diff = touchCurrentX - touchStartX;
    var slides = carouselTrack.querySelectorAll('.carousel-slide');
    if (Math.abs(diff) > 40) {
      if (diff < 0) carouselIndex = Math.min(carouselIndex + 1, slides.length - 1);
      else carouselIndex = Math.max(carouselIndex - 1, 0);
    }
    updateCarousel();
    touchStartX = 0;
    touchCurrentX = 0;
    startAutoPlay();
  }

  // ====== Lightbox ======
  var lightbox = document.getElementById('lightbox');
  var lightboxImg = document.getElementById('lightboxImg');
  var lightboxCounter = document.getElementById('lightboxCounter');
  var lightboxThumbs = document.getElementById('lightboxThumbs');
  var lightboxMain = document.getElementById('lightboxMain');
  var currentProduct = null;
  var currentImageIdx = 0;
  var lbTouchStartX = 0;

  function openLightbox(product) {
    currentProduct = product;
    currentImageIdx = 0;
    showLightboxImage();
    renderLightboxThumbs();
    lightbox.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.classList.remove('show');
    document.body.style.overflow = '';
    currentProduct = null;
  }

  function showLightboxImage() {
    if (!currentProduct) return;
    var images = getImages(currentProduct);
    lightboxImg.src = images[currentImageIdx];
    lightboxCounter.textContent = (currentImageIdx + 1) + ' / ' + images.length;
    // Update thumbs
    lightboxThumbs.querySelectorAll('.thumb').forEach(function(t, i) {
      t.classList.toggle('active', i === currentImageIdx);
    });
    // Hide nav buttons if only 1 image
    document.getElementById('lightboxPrev').style.display = images.length > 1 ? '' : 'none';
    document.getElementById('lightboxNext').style.display = images.length > 1 ? '' : 'none';
  }

  function renderLightboxThumbs() {
    if (!currentProduct) return;
    var images = getImages(currentProduct);
    if (images.length <= 1) {
      lightboxThumbs.innerHTML = '';
      return;
    }
    lightboxThumbs.innerHTML = images.map(function(url, i) {
      return '<img class="thumb' + (i === 0 ? ' active' : '') + '" src="' + escapeAttr(url) + '" data-idx="' + i + '">';
    }).join('');
    lightboxThumbs.querySelectorAll('.thumb').forEach(function(t) {
      t.addEventListener('click', function() {
        currentImageIdx = parseInt(this.getAttribute('data-idx'));
        showLightboxImage();
      });
    });
  }

  function lightboxPrev() {
    if (!currentProduct) return;
    currentImageIdx = (currentImageIdx - 1 + getImages(currentProduct).length) % getImages(currentProduct).length;
    showLightboxImage();
  }

  function lightboxNext() {
    if (!currentProduct) return;
    currentImageIdx = (currentImageIdx + 1) % getImages(currentProduct).length;
    showLightboxImage();
  }

  // Lightbox events
  document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', function(e) {
    if (e.target === lightbox) closeLightbox();
  });
  document.getElementById('lightboxPrev').addEventListener('click', function(e) {
    e.stopPropagation();
    lightboxPrev();
  });
  document.getElementById('lightboxNext').addEventListener('click', function(e) {
    e.stopPropagation();
    lightboxNext();
  });

  // Keyboard navigation
  document.addEventListener('keydown', function(e) {
    if (!currentProduct) return;
    if (e.key === 'ArrowLeft') lightboxPrev();
    else if (e.key === 'ArrowRight') lightboxNext();
    else if (e.key === 'Escape') closeLightbox();
  });

  // Lightbox touch swipe
  lightboxMain.addEventListener('touchstart', function(e) {
    lbTouchStartX = e.touches[0].clientX;
  }, { passive: true });

  lightboxMain.addEventListener('touchend', function(e) {
    if (!currentProduct) return;
    var diff = e.changedTouches[0].clientX - lbTouchStartX;
    if (Math.abs(diff) > 50) {
      if (diff < 0) lightboxNext();
      else lightboxPrev();
    }
  });

  // ====== Product Grid ======
  function renderProducts() {
    if (products.length === 0) {
      showEmpty();
      return;
    }
    var cards = products.map(function(p) {
      var imgs = getImages(p);
      var firstImg = imgs.length > 0 ? imgs[0] : '';
      var imgCount = imgs.length > 1 ? '<span class="img-count">' + imgs.length + '\u5F20</span>' : '';
      return '<div class="product-card" data-id="' + escapeAttr(p.id) + '">' +
        '<div class="img-wrap">' +
          '<img src="' + escapeAttr(firstImg) + '" alt="' + escapeAttr(p.title) + '" loading="lazy">' +
          imgCount +
        '</div>' +
        '<div class="info"><div class="title">' + escapeHtml(p.title) + '</div></div>' +
      '</div>';
    }).join('');

    app.innerHTML = '<div class="product-grid">' + cards + '</div>';

    // Click to open lightbox
    app.querySelectorAll('.product-card').forEach(function(card) {
      card.addEventListener('click', function() {
        var pid = this.getAttribute('data-id');
        var product = products.find(function(p) { return p.id === pid; });
        if (product) openLightbox(product);
      });
    });
  }

  // ====== Init ======
  (async function init() {
    try {
      var data = await API.fetchProducts();
      products = data.products;
      buildCarousel();
      renderProducts();
      if (loading) loading.remove();
    } catch (err) {
      showError('\u52A0\u8F7D\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5');
    }
  })();
})();
