/* ==========================================================================
   DnsMgr Modern UI Interaction Enhancements
   无侵入全局交互增强：顶部加载条、深色模式切换、Ctrl+K 全局命令面板、复制微交互、平滑回顶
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

  // 2. 深色模式（浅色 / 深色 / 跟随系统）
  var THEME_KEY = 'dnsmgr_theme';

  function getThemeMode() {
    try {
      return localStorage.getItem(THEME_KEY) || 'system';
    } catch (e) {
      return 'light';
    }
  }

  function resolveTheme(mode) {
    if (mode === 'dark' || mode === 'light') return mode;
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  function applyTheme(mode) {
    var resolved = resolveTheme(mode);
    document.documentElement.setAttribute('data-theme', resolved);
    var btn = document.getElementById('ui-theme-toggle');
    if (btn) {
      var icon = mode === 'dark' ? 'fa-moon-o' : (mode === 'light' ? 'fa-sun-o' : 'fa-adjust');
      var label = mode === 'dark' ? '当前：深色模式（点击切为浅色）' : (mode === 'light' ? '当前：浅色模式（点击切为跟随系统）' : '当前：跟随系统（点击切为深色）');
      btn.title = label;
      btn.innerHTML = '<i class="fa ' + icon + ' fa-fw"></i>';
    }
  }

  window.dnsmgrToggleTheme = function () {
    var cur = getThemeMode();
    var next = cur === 'system' ? 'dark' : (cur === 'dark' ? 'light' : 'system');
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    applyTheme(next);
    if (typeof layer !== 'undefined') {
      var text = next === 'dark' ? '已切换至深色模式' : (next === 'light' ? '已切换至浅色模式' : '已切换为跟随系统外观');
      layer.msg(text, { time: 1100 });
    }
  };

  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onMqChange = function () {
      if (getThemeMode() === 'system') applyTheme('system');
    };
    if (mq.addEventListener) mq.addEventListener('change', onMqChange);
    else if (mq.addListener) mq.addListener(onMqChange);
  }

  // 3. 统一现代复制反馈函数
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

  // 4. 全局命令面板（Ctrl / Cmd + K）
  var cmdBackdrop = null;
  var cmdInput = null;
  var cmdList = null;
  var cmdItems = [];
  var cmdActiveIdx = 0;
  var cmdTimer = null;

  function collectStaticCommands() {
    var list = [];
    $('.sidebar-menu a[href]').each(function () {
      var href = $(this).attr('href');
      if (!href || href === '#' || href.indexOf('javascript:') === 0) return;
      var text = $.trim($(this).text());
      if (!text) return;
      var iconEl = $(this).find('i').first();
      var icon = iconEl.length ? iconEl.attr('class') : 'fa fa-angle-right';
      list.push({ group: '功能导航', title: text, sub: href, icon: icon, url: href });
    });
    list.push({
      group: '快捷操作',
      title: '切换深色 / 浅色 / 跟随系统主题',
      sub: 'Theme',
      icon: 'fa fa-adjust',
      action: function () { window.dnsmgrToggleTheme(); }
    });
    return list;
  }

  function ensureCmdModal() {
    if (cmdBackdrop) return;
    var html =
      '<div id="ui-cmd-backdrop">' +
        '<div class="ui-cmd-dialog" role="dialog" aria-modal="true">' +
          '<div class="ui-cmd-input-wrap">' +
            '<i class="fa fa-search"></i>' +
            '<input type="text" class="ui-cmd-input" id="ui-cmd-input" placeholder="输入域名、账户或功能菜单名称..." autocomplete="off">' +
            '<kbd style="font-size:11px;padding:2px 6px;border-radius:4px;">ESC</kbd>' +
          '</div>' +
          '<div class="ui-cmd-results" id="ui-cmd-results"></div>' +
          '<div class="ui-cmd-footer">' +
            '<span>↑↓ 选择 · Enter 直达 · ESC 关闭</span>' +
            '<span>聚合DNS 全局命令面板</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    $('body').append(html);
    cmdBackdrop = $('#ui-cmd-backdrop');
    cmdInput = $('#ui-cmd-input');
    cmdList = $('#ui-cmd-results');

    cmdBackdrop.on('click', function (e) {
      if (e.target === this) closeCmd();
    });
    cmdInput.on('input', function () {
      var kw = $.trim($(this).val());
      clearTimeout(cmdTimer);
      renderCmdResults(kw, null);
      cmdTimer = setTimeout(function () {
        fetchRemoteCmd(kw);
      }, 180);
    });
    cmdInput.on('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (cmdItems.length > 0) {
          cmdActiveIdx = (cmdActiveIdx + 1) % cmdItems.length;
          highlightCmd();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (cmdItems.length > 0) {
          cmdActiveIdx = (cmdActiveIdx - 1 + cmdItems.length) % cmdItems.length;
          highlightCmd();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (cmdItems[cmdActiveIdx]) {
          runCmdItem(cmdItems[cmdActiveIdx]);
        }
      } else if (e.key === 'Escape') {
        closeCmd();
      }
    });
  }

  function fetchRemoteCmd(kw) {
    $.ajax({
      url: '/quicksearch',
      type: 'POST',
      data: { kw: kw },
      dataType: 'json',
      global: false,
      success: function (res) {
        if (res && res.code === 0 && res.data) {
          renderCmdResults(kw, res.data);
        }
      }
    });
  }

  function renderCmdResults(kw, remote) {
    var lower = (kw || '').toLowerCase();
    var all = [];

    if (remote && remote.domains && remote.domains.length > 0) {
      remote.domains.forEach(function (d) {
        all.push({
          group: '域名解析',
          title: d.name + (d.remark ? ' · ' + d.remark : ''),
          sub: d.typename || '',
          icon: 'fa fa-globe',
          url: d.url
        });
      });
    }
    if (remote && remote.accounts && remote.accounts.length > 0) {
      remote.accounts.forEach(function (a) {
        all.push({
          group: '域名账户',
          title: (a.remark ? a.remark + ' (' + a.name + ')' : a.name),
          sub: a.typename || '',
          icon: 'fa fa-lock',
          url: a.url
        });
      });
    }

    var statics = collectStaticCommands().filter(function (item) {
      return !lower || item.title.toLowerCase().indexOf(lower) !== -1 || item.sub.toLowerCase().indexOf(lower) !== -1;
    });
    all = all.concat(statics);
    cmdItems = all;
    cmdActiveIdx = 0;

    if (all.length === 0) {
      cmdList.html('<div style="text-align:center;padding:28px 10px;color:#94a3b8;font-size:13px;">没有找到匹配的域名或功能</div>');
      return;
    }

    var html = '';
    var lastGroup = '';
    all.forEach(function (item, idx) {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        html += '<div class="ui-cmd-group">' + escapeCmd(lastGroup) + '</div>';
      }
      html += '<div class="ui-cmd-item' + (idx === 0 ? ' active' : '') + '" data-idx="' + idx + '">' +
        '<span class="ui-cmd-item-left"><i class="' + escapeCmd(item.icon) + '"></i><span>' + escapeCmd(item.title) + '</span></span>' +
        '<span class="ui-cmd-item-sub">' + escapeCmd(item.sub) + '</span>' +
      '</div>';
    });
    cmdList.html(html);
    cmdList.find('.ui-cmd-item').on('click', function () {
      var idx = parseInt($(this).data('idx'), 10);
      if (cmdItems[idx]) runCmdItem(cmdItems[idx]);
    });
  }

  function highlightCmd() {
    var $els = cmdList.find('.ui-cmd-item');
    $els.removeClass('active');
    var $cur = $els.eq(cmdActiveIdx).addClass('active');
    if ($cur.length && $cur[0].scrollIntoView) {
      $cur[0].scrollIntoView({ block: 'nearest' });
    }
  }

  function runCmdItem(item) {
    closeCmd();
    if (typeof item.action === 'function') {
      item.action();
    } else if (item.url) {
      window.location.href = item.url;
    }
  }

  function escapeCmd(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function openCmd() {
    ensureCmdModal();
    cmdBackdrop.addClass('open');
    cmdInput.val('').focus();
    renderCmdResults('', null);
    fetchRemoteCmd('');
  }

  function closeCmd() {
    if (cmdBackdrop) cmdBackdrop.removeClass('open');
  }

  window.dnsmgrOpenCmd = openCmd;

  $(function () {
    applyTheme(getThemeMode());

    $(document).ajaxStart(function () {
      activeAjax++;
      startProgress();
    });
    $(document).ajaxStop(function () {
      activeAjax = 0;
      finishProgress();
    });

    $(document).on('click', '.sidebar-menu a[href]', function () {
      var href = $(this).attr('href');
      if (href && href !== '#' && href.indexOf('javascript:') !== 0 && !$(this).attr('target')) {
        activeAjax = 1;
        startProgress();
      }
    });

    // 全局快捷键 Ctrl+K / Cmd+K
    $(document).on('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
        e.preventDefault();
        if (cmdBackdrop && cmdBackdrop.hasClass('open')) {
          closeCmd();
        } else {
          openCmd();
        }
      } else if (e.key === 'Escape' && cmdBackdrop && cmdBackdrop.hasClass('open')) {
        closeCmd();
      }
    });

    // 回到顶部悬浮按钮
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

    if ($.fn && $.fn.tooltip) {
      $('[data-toggle="tooltip"]').tooltip({ container: 'body' });
    }
  });
})(window, document, window.jQuery);
