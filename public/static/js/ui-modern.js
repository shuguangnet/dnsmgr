/* ==========================================================================
   DnsMgr Modern UI Interaction Enhancements
   无侵入全局交互增强：顶部加载条、复制微交互、平滑回顶、快捷键支持
   ========================================================================== */
(function (window, document, $) {
  'use strict';

  // 1. 顶部轻量加载进度条（监听全局 Ajax 与页面导航）
  var bar = null;
  var activeAjax = 0;
  var hideTimer = null;

  function ensureBar() {
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ui-top-progress';
      document.body.appendChild(bar);
    }
    return bar;
  }

  function startProgress() {
    var el = ensureBar();
    clearTimeout(hideTimer);
    el.style.opacity = '1';
    el.style.width = '35%';
    setTimeout(function () {
      if (activeAjax > 0) el.style.width = '78%';
    }, 180);
  }

  function finishProgress() {
    if (!bar) return;
    bar.style.width = '100%';
    hideTimer = setTimeout(function () {
      bar.style.opacity = '0';
      setTimeout(function () {
        if (activeAjax === 0) bar.style.width = '0';
      }, 240);
    }, 160);
  }

  // 2. 统一现代复制反馈函数（带按钮短暂对勾状态）
  window.dnsmgrCopy = function (text, triggerEl) {
    function onSuccess() {
      if (triggerEl) {
        var $btn = $(triggerEl);
        if (!$btn.data('orig-html')) {
          $btn.data('orig-html', $btn.html());
        }
        $btn.html('<i class="fa fa-check"></i> 已复制');
        clearTimeout($btn.data('copy-timer'));
        $btn.data('copy-timer', setTimeout(function () {
          $btn.html($btn.data('orig-html'));
        }, 1600));
      }
      if (typeof layer !== 'undefined') {
        layer.msg('已复制到剪贴板', { icon: 1, time: 1200 });
      }
    }

    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        onSuccess();
      } catch (e) {
        if (typeof layer !== 'undefined') {
          layer.alert('复制失败，请手动选中复制', { icon: 2 });
        }
      }
      document.body.removeChild(ta);
    }

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(onSuccess, fallback);
    } else {
      fallback();
    }
  };

  $(function () {
    // 绑定全局 Ajax 进度条
    $(document).ajaxStart(function () {
      activeAjax++;
      startProgress();
    });
    $(document).ajaxStop(function () {
      activeAjax = 0;
      finishProgress();
    });

    // 侧边栏菜单跳转时触发顶部细进度条
    $(document).on('click', '.sidebar-menu a[href]', function () {
      var href = $(this).attr('href');
      if (href && href !== '#' && href.indexOf('javascript:') !== 0 && !$(this).attr('target')) {
        activeAjax = 1;
        startProgress();
      }
    });

    // 3. 回到顶部悬浮按钮
    var backBtn = document.createElement('button');
    backBtn.id = 'ui-back-top';
    backBtn.type = 'button';
    backBtn.title = '回到顶部';
    backBtn.innerHTML = '<i class="fa fa-arrow-up"></i>';
    document.body.appendChild(backBtn);

    function toggleBackTop() {
      if ((window.pageYOffset || document.documentElement.scrollTop) > 320) {
        backBtn.classList.add('visible');
      } else {
        backBtn.classList.remove('visible');
      }
    }
    window.addEventListener('scroll', toggleBackTop, { passive: true });
    toggleBackTop();

    backBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // 4. 自动启用 Bootstrap Tooltip（如有）
    if ($.fn && $.fn.tooltip) {
      $('[data-toggle="tooltip"]').tooltip({ container: 'body' });
    }
  });
})(window, document, window.jQuery);
