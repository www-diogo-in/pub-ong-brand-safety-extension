/**
 * Display Whitelist & Auditor Brand Safe - Content Script (Google Ads UI)
 * Analisa a tabela "Onde os anúncios foram apresentados" / "Where ads were shown"
 */

(function () {
  if (window.__dwGoogleAdsInjected) return;
  window.__dwGoogleAdsInjected = true;

  const AUDIT_BTN_ID = 'dw-gads-audit-bar';
  let lastAuditResults = new Map(); // rowKey -> result
  let isScanning = false;
  let hasStartedAudit = false;
  let scrollScanTimer = null;
  let detailsVisible = false;
  let barDismissed = false;
  let userMaxA2CR = 30.0;

  if (typeof chrome !== 'undefined' && chrome.storage?.sync) {
    chrome.storage.sync.get(['customThresholds', 'maxAdsToContentRatio'], (cfg) => {
      if (cfg && cfg.customThresholds && cfg.maxAdsToContentRatio !== undefined && cfg.maxAdsToContentRatio !== null && cfg.maxAdsToContentRatio !== '') {
        userMaxA2CR = parseFloat(cfg.maxAdsToContentRatio) || 30.0;
      }
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync') {
        chrome.storage.sync.get(['customThresholds', 'maxAdsToContentRatio'], (cfg) => {
          if (cfg && cfg.customThresholds && cfg.maxAdsToContentRatio !== undefined && cfg.maxAdsToContentRatio !== null && cfg.maxAdsToContentRatio !== '') {
            userMaxA2CR = parseFloat(cfg.maxAdsToContentRatio) || 30.0;
          } else {
            userMaxA2CR = 30.0;
          }
          if (lastAuditResults.size > 0) {
            const currentItems = extractPlacementsFromDOM();
            reapplyKnownBadges(currentItems);
            updateStatsUI();
          }
        });
      }
    });
  }

  function isPlacementTablePresent() {
    return Boolean(
      document.querySelector('automatic-placement-view') ||
      document.querySelector('ess-cell[essfield="display_name"]')
    );
  }

  function isSummaryOrIgnoredRow(cell, rawText, rawHref) {
    if (!rawText || rawText === '--') return true;
    const lower = rawText.toLowerCase();
    if (
      lower.startsWith('total:') ||
      lower.startsWith('total ') ||
      lower === 'total' ||
      lower === 'outros' ||
      lower === 'other' ||
      lower.startsWith('total: onde os anúncios')
    ) {
      return true;
    }

    const row = cell.closest('[role="row"]') || cell.parentElement;
    if (row) {
      if (
        row.querySelector('.particle-table-summary-label, .particle-table-segmented-summary-label-text') ||
        row.classList.contains('particle-table-summary-row') ||
        row.classList.contains('summary-row') ||
        row.getAttribute('aria-rowindex') === '1' && !rawHref && lower.includes('total')
      ) {
        return true;
      }
    }

    if (cell.querySelector('.particle-table-summary-label, .particle-table-segmented-summary-label-text')) {
      return true;
    }

    return false;
  }

  function extractPlacementsFromDOM() {
    const cells = document.querySelectorAll('ess-cell[essfield="display_name"]');
    const itemsMap = new Map();

    cells.forEach((cell) => {
      const link = cell.querySelector('a[debugid="display-name-link"], a.ess-cell-link, a[href*="youtube.com"], a[href*="youtu.be"], a[href]');
      const nameWrap = cell.querySelector('[debugid="display-name"]') || cell;
      const rawText = (link ? link.textContent : nameWrap.textContent || '').trim();
      let rawHref = link ? (link.getAttribute('href') || link.href || '') : '';

      if (isSummaryOrIgnoredRow(cell, rawText, rawHref)) return;

      const row = cell.closest('[role="row"]') || cell.parentElement;
      if (!rawHref && row) {
        const rowYtLink = row.querySelector('a[href*="youtube.com"], a[href*="youtu.be"], ess-cell[essfield="url"] a[href], ess-cell[essfield="placement_url"] a[href]');
        if (rowYtLink) {
          rawHref = rowYtLink.getAttribute('href') || rowYtLink.href || '';
        }
      }
      const typeCell = row ? row.querySelector('ess-cell[essfield="placement_type"]') : null;
      const rawType = typeCell ? typeCell.textContent.trim() : '';

      const rowKey = (rawHref || rawText).toLowerCase();
      cell.setAttribute('data-dw-row-id', rowKey);

      if (!itemsMap.has(rowKey)) {
        itemsMap.set(rowKey, {
          id: rowKey,
          value: rawText,
          url: rawHref,
          type: rawType,
          label: rawText,
          cellElements: [cell]
        });
      } else {
        itemsMap.get(rowKey).cellElements.push(cell);
      }
    });

    return Array.from(itemsMap.values());
  }

  function reapplyKnownBadges(items) {
    items.forEach((it) => {
      const cached = lastAuditResults.get(it.id);
      if (cached) {
        it.cellElements.forEach((cell) => {
          if (!cell.querySelector('.dw-inline-badge')) {
            applyBadgeToCell(cell, cached);
          }
        });
      }
    });
  }

  function injectStyles() {
    if (document.getElementById('dw-gads-styles')) return;
    const style = document.createElement('style');
    style.id = 'dw-gads-styles';
    style.textContent = `
      #${AUDIT_BTN_ID} {
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 999999;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-left: 4px solid #0284c7;
        border-radius: 8px;
        box-shadow: 0 10px 28px rgba(15, 23, 42, 0.18);
        padding: 10px 14px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12px;
        color: #1e293b;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-width: 640px;
      }
      .dw-gads-bar-top {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .dw-gads-progress {
        font-size: 11px;
        color: #475569;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 4px;
        padding: 5px 8px;
        display: none;
      }
      .dw-gads-btn {
        background: #0284c7;
        color: #fff;
        border: none;
        border-radius: 4px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .dw-gads-btn:hover { background: #0369a1; }
      .dw-gads-btn:disabled { opacity: 0.6; cursor: wait; }
      .dw-gads-close {
        margin-left: auto;
        background: transparent;
        border: none;
        color: #64748b;
        font-size: 15px;
        line-height: 1;
        padding: 2px 6px;
        border-radius: 4px;
        cursor: pointer;
      }
      .dw-gads-close:hover {
        background: #f1f5f9;
        color: #0f172a;
      }
      .dw-gads-btn-secondary {
        background: #f1f5f9;
        color: #334155;
        border: 1px solid #cbd5e1;
      }
      .dw-gads-btn-secondary:hover { background: #e2e8f0; }
      .dw-gads-btn-danger {
        background: #dc2626;
      }
      .dw-gads-btn-danger:hover { background: #b91c1c; }
      .dw-gads-stats {
        display: inline-flex;
        gap: 8px;
        font-weight: 600;
      }
      .dw-stat-safe { color: #15803d; }
      .dw-stat-excl { color: #dc2626; }
      .dw-stat-pend { color: #0369a1; }
      .dw-inline-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 8px;
        padding: 2px 7px;
        border-radius: 4px;
        font-size: 11px;
        font-weight: 600;
        vertical-align: middle;
        white-space: nowrap;
        cursor: pointer;
      }
      .dw-badge-safe {
        background: #dcfce7;
        color: #15803d;
        border: 1px solid #86efac;
      }
      .dw-badge-warning {
        background: #fef3c7 !important;
        color: #b45309 !important;
        border: 1px solid #fcd34d !important;
      }
      .dw-badge-exclude {
        background: #fee2e2;
        color: #b91c1c;
        border: 1px solid #fca5a5;
      }
      .dw-badge-pending {
        background: #e0f2fe;
        color: #0369a1;
        border: 1px solid #7dd3fc;
      }
      .dw-badge-unknown {
        background: #fef9c3;
        color: #854d0e;
        border: 1px solid #fde047;
      }
      .dw-details-drawer {
        display: none;
        max-height: 280px;
        overflow-y: auto;
        border-top: 1px solid #e2e8f0;
        padding-top: 8px;
      }
      .dw-details-drawer.open {
        display: block;
      }
      .dw-details-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
      }
      .dw-details-table th,
      .dw-details-table td {
        text-align: left;
        padding: 5px 6px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: top;
      }
      .dw-details-table th {
        color: #475569;
        font-weight: 700;
        background: #f8fafc;
        position: sticky;
        top: 0;
      }
      .dw-reason-list {
        margin: 0;
        padding-left: 14px;
        color: #475569;
      }
      .dw-popover {
        position: fixed;
        z-index: 1000000;
        background: #0f172a;
        color: #f8fafc;
        border-radius: 6px;
        padding: 10px 12px;
        font-size: 11px;
        max-width: 340px;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.25);
        line-height: 1.45;
      }
      .dw-popover-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
      }
      .dw-popover-title {
        font-weight: 700;
        color: #38bdf8;
        word-break: break-word;
      }
      .dw-popover-close {
        background: transparent;
        border: none;
        color: #94a3b8;
        font-size: 14px;
        line-height: 1;
        padding: 2px 5px;
        margin: -2px -4px 0 0;
        border-radius: 4px;
        cursor: pointer;
        flex-shrink: 0;
      }
      .dw-popover-close:hover {
        background: #1e293b;
        color: #ffffff;
      }
      .dw-popover ul {
        margin: 4px 0 0 14px;
        padding: 0;
      }
    `;
    document.head.appendChild(style);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let popoverOutsideHandler = null;
  let popoverKeyHandler = null;

  function closeExistingPopover() {
    if (popoverOutsideHandler) {
      document.removeEventListener('click', popoverOutsideHandler);
      popoverOutsideHandler = null;
    }
    if (popoverKeyHandler) {
      document.removeEventListener('keydown', popoverKeyHandler);
      popoverKeyHandler = null;
    }
    const old = document.getElementById('dw-active-popover');
    if (old) old.remove();
  }

  function formatNumberAbbrev(n) {
    const num = parseInt(n, 10);
    if (isNaN(num) || num <= 0) return '0';
    if (num >= 1000000) {
      const v = (num / 1000000).toFixed(1).replace(/\.0$/, '');
      return v + 'M';
    }
    if (num >= 1000) {
      const v = (num / 1000).toFixed(1).replace(/\.0$/, '');
      return v + 'k';
    }
    return num.toLocaleString();
  }

  function isWhitelistedResult(result) {
    if (!result || result.exclude_advised || result.status === 'exclude_advised') return false;
    if (result.is_whitelist || result.metrics?.is_whitelist || result.label === 'Website Whitelist pub.ong' || result.label === 'Whitelist YT') {
      return true;
    }
    if (Array.isArray(result.reasons)) {
      return result.reasons.some((r) => {
        const lower = String(r || '').toLowerCase();
        return !lower.includes('não consta') && !lower.includes('fora da') && (
          lower.includes('presente na display whitelist') ||
          lower.includes('presente na youtube whitelist')
        );
      });
    }
    return false;
  }

  function formatSafeBadgeText(result) {
    if (!result) return 'Website Seguro';

    const type = result.target_type || (result.id?.startsWith('app:') ? 'google_play' : (result.id?.startsWith('ios:') ? 'app_store' : (result.id?.startsWith('yt:') || result.target_key?.startsWith('yt:') ? 'youtube' : 'domain')));

    // 1. Whitelist pub.ong (Prioridade máxima: verde sempre)
    if (isWhitelistedResult(result)) {
      return type === 'youtube' ? (result.label || 'Whitelist YT') : 'Website Whitelist pub.ong';
    }

    // 2. Aplicações (Google Play e Apple App Store)
    if (type === 'google_play' || type === 'app_store') {
      const reviews = result.app_reviews_count ?? result.metrics?.app_reviews_count;
      if (reviews !== undefined && reviews !== null && reviews > 0) {
        return `App com ${formatNumberAbbrev(reviews)} reviews`;
      }
      if (result.label && result.label !== 'App Segura' && result.label !== 'Seguro') {
        return result.label;
      }
      return 'App com reviews';
    }

    // 3. Canais YouTube
    if (type === 'youtube') {
      return result.label || 'Whitelist YT';
    }

    // 4. Websites / Domínios
    const rank = result.semrush_rank ?? result.global_rank ?? result.metrics?.semrush_rank ?? result.metrics?.global_rank;
    if (rank !== undefined && rank !== null && rank > 0) {
      return `Website com ranking ${rank}`;
    }

    const age = result.domain_age_years ?? result.metrics?.domain_age_years;
    if (age !== undefined && age !== null && age > 0) {
      const ageInt = Math.max(1, Math.floor(age));
      return `Domínio com >${ageInt} anos`;
    }

    if (result.label && result.label !== 'Website Seguro' && result.label !== 'Seguro') {
      return result.label;
    }

    return 'Website Seguro';
  }

  function showBadgePopover(badgeEl, result) {
    closeExistingPopover();
    const pop = document.createElement('div');
    pop.id = 'dw-active-popover';
    pop.className = 'dw-popover';

    const typeMap = {
      domain: 'Website',
      google_play: 'App Google Play',
      app_store: 'App App Store',
      youtube: 'Canal YouTube'
    };
    const typeLabel = (result.target_type === 'youtube' && String(result.target_key || '').startsWith('yt:video:'))
      ? 'Vídeo YouTube'
      : (typeMap[result.target_type] || result.target_type || 'Posicionamento');
    const displayLabel = result.status === 'safe' ? formatSafeBadgeText(result) : (result.label || result.status);
    const reasons = Array.isArray(result.reasons) && result.reasons.length
      ? result.reasons
      : ['Sem detalhes adicionais registados.'];

    let metricsHtml = '';
    const rank = result.semrush_rank ?? result.global_rank ?? result.metrics?.semrush_rank ?? result.metrics?.global_rank;
    const age = result.domain_age_years ?? result.metrics?.domain_age_years;
    const reviews = result.app_reviews_count ?? result.metrics?.app_reviews_count;
    const ytChannelName = result.metrics?.yt_channel_name || '';
    const ytChannelId = result.metrics?.yt_channel_id || '';
    const ytViews = result.yt_views_count ?? result.metrics?.yt_views_count;
    const a2crRaw = result.sincera_a2cr ?? result.metrics?.sincera_a2cr;
    const a2crNum = (a2crRaw !== undefined && a2crRaw !== null && a2crRaw !== '') ? parseFloat(a2crRaw) : null;
    const hasValidA2cr = (a2crNum !== null && !isNaN(a2crNum) && a2crNum >= 0);

    if (rank || age || reviews || ytChannelName || ytChannelId || (ytViews !== undefined && ytViews !== null) || hasValidA2cr) {
      metricsHtml = '<div style="margin:6px 0; padding:6px 8px; background:#1e293b; border:1px solid #334155; border-radius:4px; font-size:11px;">';
      if (ytChannelName || ytChannelId) {
        const chText = ytChannelName ? `${escapeHtml(ytChannelName)}${ytChannelId ? ` (${escapeHtml(ytChannelId)})` : ''}` : escapeHtml(ytChannelId);
        metricsHtml += `<div>📺 <strong>Canal YouTube:</strong> ${chText}</div>`;
      }
      if (ytViews !== undefined && ytViews !== null) {
        metricsHtml += `<div>👁️ <strong>Visualizações:</strong> ${escapeHtml(formatNumberAbbrev(ytViews))} (${Number(ytViews).toLocaleString('pt-PT')})</div>`;
      }
      if (rank) metricsHtml += `<div>📈 <strong>Ranking:</strong> ${escapeHtml(rank)}</div>`;
      if (age) metricsHtml += `<div>📅 <strong>Idade do Domínio:</strong> ${escapeHtml(age)} anos</div>`;
      if (reviews) metricsHtml += `<div>⭐ <strong>Avaliações:</strong> ${escapeHtml(formatNumberAbbrev(reviews))}</div>`;
      if (hasValidA2cr) metricsHtml += `<div>📊 <strong>OpenSincera A2CR:</strong> ${(a2crNum * 100).toFixed(1)}%</div>`;
      metricsHtml += '</div>';
    }

    let mfaExplanation = '';
    const info = getPlacementBadgeInfo(result);
    const isMfaWarning = Boolean(info.isMfaWarn || (info.label && info.label.includes('possível MFA')) || result.reasons?.some((r) => r.includes('MFA')));
    const isNoMfaData = Boolean(info.isNoMfa || (info.label && info.label.includes('sem av. MFA')) || result.reasons?.some((r) => r.includes('sem av. MFA') || r.includes('Sem score')));
    const isWl = isWhitelistedResult(result);
    const isYtExcluded = Boolean(result.target_type === 'youtube' && (result.exclude_advised || result.status === 'exclude_advised'));

    if (isMfaWarning) {
      mfaExplanation = `
        <div style="margin:8px 0; padding:8px 10px; background:#451a03; border:1px solid #b45309; border-radius:4px; font-size:11px; line-height:1.45; color:#fef3c7;">
          <strong>⚠️ O que é MFA (Made for Advertising)?</strong><br>
          Sites concebidos primordialmente para gerar receitas publicitárias, apresentando uma densidade excessiva de anúncios face ao conteúdo editorial (rácio Ads-to-Content Ratio elevado), rotação agressiva de banners e tráfego de arbitragem. Podem apresentar ranking básico, mas têm baixo valor e risco de visibilidade para os anunciantes.
        </div>
      `;
    } else if (isNoMfaData) {
      mfaExplanation = `
        <div style="margin:8px 0; padding:8px 10px; background:#1e293b; border:1px solid #eab308; border-radius:4px; font-size:11px; line-height:1.45; color:#fef08a;">
          <strong>ℹ️ Sem avaliação MFA:</strong><br>
          Este domínio cumpre os requisitos de Brand Safety (ranking ou antiguidade do domínio), mas ainda não possui avaliação de rácio de anúncios (A2CR) analisada no OpenSincera.
        </div>
      `;
    } else if (isWl) {
      if (result.target_type === 'youtube') {
        mfaExplanation = `
          <div style="margin:8px 0; padding:8px 10px; background:#064e3b; border:1px solid #10b981; border-radius:4px; font-size:11px; line-height:1.45; color:#d1fae5;">
            <strong>⭐ YouTube Whitelist pub.ong:</strong><br>
            Canal verificado e aprovado manualmente pela comunidade pub.ong.
          </div>
        `;
      } else {
        mfaExplanation = `
          <div style="margin:8px 0; padding:8px 10px; background:#064e3b; border:1px solid #10b981; border-radius:4px; font-size:11px; line-height:1.45; color:#d1fae5;">
            <strong>⭐ Display Whitelist pub.ong:</strong><br>
            Website verificado e aprovado manualmente pela comunidade pub.ong. Isento de verificações adicionais de MFA.
          </div>
        `;
      }
    } else if (isYtExcluded) {
      mfaExplanation = `
        <div style="margin:8px 0; padding:8px 10px; background:#450a0a; border:1px solid #dc2626; border-radius:4px; font-size:11px; line-height:1.45; color:#fee2e2;">
          <strong>⛔ Canal fora da YouTube Whitelist pub.ong:</strong><br>
          Canais de música e infantis não são recomendados, ou este canal não existe na
          <a href="https://pub.ong/canais-de-youtube-brand-safe-em-portugal-whitelist" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc; text-decoration:underline; font-weight:600;">YouTube Whitelist pub.ong</a>.
        </div>
      `;
    }

    pop.innerHTML = `
      <div class="dw-popover-header">
        <div class="dw-popover-title">${escapeHtml(typeLabel)}: ${escapeHtml(result.target_key || result.label)}</div>
        <button type="button" class="dw-popover-close" aria-label="Fechar" title="Fechar">✕</button>
      </div>
      <div style="font-weight:600; margin-bottom:4px;">Resultado: <span style="color:#38bdf8;">${escapeHtml(displayLabel)}</span></div>
      ${metricsHtml}
      ${mfaExplanation}
      <ul>${reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
    `;

    document.body.appendChild(pop);
    const closeBtn = pop.querySelector('.dw-popover-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeExistingPopover();
      });
    }
    pop.addEventListener('click', (e) => {
      e.stopPropagation();
    });
    const rect = badgeEl.getBoundingClientRect();
    const top = Math.min(window.innerHeight - pop.offsetHeight - 12, rect.bottom + 6);
    const left = Math.min(window.innerWidth - pop.offsetWidth - 12, Math.max(12, rect.left));
    pop.style.top = `${Math.max(12, top)}px`;
    pop.style.left = `${left}px`;

    popoverKeyHandler = (e) => {
      if (e.key === 'Escape') {
        closeExistingPopover();
      }
    };
    document.addEventListener('keydown', popoverKeyHandler);

    setTimeout(() => {
      if (!document.getElementById('dw-active-popover')) return;
      popoverOutsideHandler = (e) => {
        if (!pop.contains(e.target) && !badgeEl.contains(e.target)) {
          closeExistingPopover();
        }
      };
      document.addEventListener('click', popoverOutsideHandler);
    }, 0);
  }

  function renderFloatingBar() {
    if (!isPlacementTablePresent() || barDismissed) {
      const existing = document.getElementById(AUDIT_BTN_ID);
      if (existing) existing.remove();
      return;
    }

    injectStyles();
    let bar = document.getElementById(AUDIT_BTN_ID);
    if (!bar) {
      bar = document.createElement('div');
      bar.id = AUDIT_BTN_ID;
      bar.innerHTML = `
        <div class="dw-gads-bar-top">
          <span style="font-weight:700;">🛡️ pub.ong Brand Safety</span>
          <button type="button" id="dwBtnAuditNow" class="dw-gads-btn">Verificar Posicionamentos</button>
          <span id="dwGadsStats" class="dw-gads-stats" style="display:none;"></span>
          <button type="button" id="dwBtnToggleDetails" class="dw-gads-btn dw-gads-btn-secondary" style="display:none;">Ver Detalhes</button>
          <button type="button" id="dwBtnCopyExclusions" class="dw-gads-btn dw-gads-btn-danger" style="display:none;">Copiar Exclusões</button>
          <button type="button" id="dwBtnCloseBar" class="dw-gads-close" title="Fechar painel">✕</button>
        </div>
        <div id="dwGadsProgress" class="dw-gads-progress"></div>
        <div id="dwDetailsDrawer" class="dw-details-drawer"></div>
      `;
      document.body.appendChild(bar);

      document.getElementById('dwBtnAuditNow').addEventListener('click', () => runAudit(false));
      document.getElementById('dwBtnCopyExclusions').addEventListener('click', copyExclusions);
      document.getElementById('dwBtnCloseBar').addEventListener('click', () => {
        barDismissed = true;
        closeExistingPopover();
        bar.remove();
      });
      document.getElementById('dwBtnToggleDetails').addEventListener('click', () => {
        detailsVisible = !detailsVisible;
        const drawer = document.getElementById('dwDetailsDrawer');
        const toggleBtn = document.getElementById('dwBtnToggleDetails');
        if (drawer) drawer.classList.toggle('open', detailsVisible);
        if (toggleBtn) toggleBtn.textContent = detailsVisible ? 'Ocultar Detalhes' : 'Ver Detalhes';
      });
    }
  }

  function setProgressMessage(text) {
    const el = document.getElementById('dwGadsProgress');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      el.textContent = '';
    } else {
      el.style.display = 'block';
      el.textContent = text;
    }
  }

  function getPlacementBadgeInfo(result) {
    if (!result) return { badgeClass: 'dw-badge-unknown', label: 'Não verificado', status: 'unknown' };
    if (result.status === 'ignored') return { status: 'ignored', label: 'Ignorado' };
    if (result.status === 'pending_external') {
      return { badgeClass: 'dw-badge-pending', label: '⏳ A verificar...', status: 'pending' };
    }
    if (result.exclude_advised || result.status === 'exclude_advised') {
      const isYt = result.target_type === 'youtube' || result.id?.startsWith('yt:') || result.target_key?.startsWith('yt:');
      const ytViews = result.yt_views_count ?? result.metrics?.yt_views_count;
      if (isYt && ytViews !== undefined && ytViews !== null && !isNaN(Number(ytViews))) {
        const viewsTxt = formatNumberAbbrev(ytViews).replace('.', ',');
        return { badgeClass: 'dw-badge-exclude', label: `⛔ Exclusão Aconselhada | ${viewsTxt} views`, status: 'exclude' };
      }
      return { badgeClass: 'dw-badge-exclude', label: '⛔ Exclusão Aconselhada', status: 'exclude' };
    }

    const type = result.target_type || (result.id?.startsWith('app:') ? 'google_play' : (result.id?.startsWith('ios:') ? 'app_store' : (result.id?.startsWith('yt:') || result.target_key?.startsWith('yt:') ? 'youtube' : 'domain')));

    if (isWhitelistedResult(result)) {
      if (type === 'youtube') {
        return { badgeClass: 'dw-badge-safe', label: '✅ Whitelist YT', status: 'safe', isWl: true };
      }
      return { badgeClass: 'dw-badge-safe', label: '✅ Website Whitelist pub.ong', status: 'safe', isWl: true };
    }

    if (result.status === 'unknown') {
      return { badgeClass: 'dw-badge-unknown', label: `⚠️ ${result.label || 'Sem dados'}`, status: 'unknown' };
    }

    if (type === 'domain') {
      const a2crRaw = (result.sincera_a2cr !== undefined && result.sincera_a2cr !== null)
        ? result.sincera_a2cr
        : (result.metrics?.sincera_a2cr !== undefined && result.metrics?.sincera_a2cr !== null ? result.metrics.sincera_a2cr : null);
      const a2cr = (a2crRaw !== null && a2crRaw !== undefined) ? parseFloat(a2crRaw) : null;

      // 1. Mau A2CR (> userMaxA2CR)
      if (a2cr !== null && a2cr >= 0 && (a2cr * 100 > userMaxA2CR)) {
        return { badgeClass: 'dw-badge-warning', label: '⚠️ Segura mas possível MFA', status: 'warning', isMfaWarn: true };
      }
      // 2. Sem pontuação A2CR
      if (a2cr === null || a2cr < 0) {
        return { badgeClass: 'dw-badge-warning', label: '⚠️ Website seguro sem av. MFA', status: 'warning', isNoMfa: true };
      }
      // 3. Bom A2CR (<= userMaxA2CR)
      if (result.status === 'safe' || !result.exclude_advised) {
        return { badgeClass: 'dw-badge-safe', label: `✅ ${formatSafeBadgeText(result)}`, status: 'safe' };
      }
    }

    if (result.status === 'warning' || result.is_warning || result.label === 'Segura mas possível MFA' || result.label === 'Website seguro sem av. MFA' || (result.label && (result.label.includes('possível MFA') || result.label.includes('sem av. MFA')))) {
      const isMfa = result.label === 'Segura mas possível MFA' || (result.label && result.label.includes('possível MFA'));
      return { badgeClass: 'dw-badge-warning', label: `⚠️ ${result.label || 'Aviso Brand Safety'}`, status: 'warning', isMfaWarn: isMfa, isNoMfa: !isMfa };
    }

    if (result.status === 'safe') {
      return { badgeClass: 'dw-badge-safe', label: `✅ ${formatSafeBadgeText(result)}`, status: 'safe' };
    }

    return { badgeClass: 'dw-badge-unknown', label: `⚠️ ${result.label || 'Não verificado'}`, status: 'unknown' };
  }

  function applyBadgeToCell(cell, result) {
    if (!cell || !result) return;
    const oldBadge = cell.querySelector('.dw-inline-badge');
    if (oldBadge) oldBadge.remove();

    const info = getPlacementBadgeInfo(result);
    if (info.status === 'ignored') {
      return;
    }

    const badge = document.createElement('span');
    const reasonsText = Array.isArray(result.reasons) ? result.reasons.join(' | ') : '';
    badge.title = `${reasonsText || info.label} (Clique para ver detalhes)`;
    badge.className = `dw-inline-badge ${info.badgeClass}`;
    badge.textContent = info.label;

    badge.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      showBadgePopover(badge, result);
    });

    const placementContainer = cell.querySelector('placement-name') || cell;
    placementContainer.appendChild(badge);
  }

  function renderDetailsDrawer() {
    const drawer = document.getElementById('dwDetailsDrawer');
    if (!drawer) return;

    const rows = [];
    lastAuditResults.forEach((res) => {
      const info = getPlacementBadgeInfo(res);
      if (info.status === 'ignored') return;

      const reasons = Array.isArray(res.reasons) && res.reasons.length
        ? `<ul class="dw-reason-list">${res.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>`
        : '—';

      rows.push(`
        <tr>
          <td><strong>${escapeHtml(res.target_key || res.id)}</strong><br><span style="color:#64748b;">${escapeHtml(res.target_type || '')}</span></td>
          <td>${escapeHtml(info.label)}</td>
          <td>${reasons}</td>
        </tr>
      `);
    });

    if (rows.length === 0) {
      drawer.innerHTML = '<div style="color:#64748b;padding:6px;">Ainda sem resultados.</div>';
      return;
    }

    drawer.innerHTML = `
      <table class="dw-details-table">
        <thead>
          <tr>
            <th>Posicionamento</th>
            <th>Estado</th>
            <th>O que foi verificado</th>
          </tr>
        </thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    `;
  }

  function updateStatsUI() {
    let safeCount = 0;
    let warnCount = 0;
    let exclCount = 0;
    let pendCount = 0;
    lastAuditResults.forEach((res) => {
      const info = getPlacementBadgeInfo(res);
      if (info.status === 'ignored') return;
      if (info.status === 'pending') pendCount++;
      else if (info.status === 'exclude') exclCount++;
      else if (info.status === 'warning') warnCount++;
      else if (info.status === 'safe') safeCount++;
    });

    const statsEl = document.getElementById('dwGadsStats');
    const copyBtn = document.getElementById('dwBtnCopyExclusions');
    const detailsBtn = document.getElementById('dwBtnToggleDetails');
    if (statsEl && lastAuditResults.size > 0) {
      statsEl.style.display = 'inline-flex';
      statsEl.innerHTML = `
        <span class="dw-stat-safe">✅ ${safeCount}</span>
        ${warnCount > 0 ? `<span class="dw-stat-warn" style="color:#b45309;font-weight:600;">⚠️ ${warnCount}</span>` : ''}
        <span class="dw-stat-excl">⛔ ${exclCount}</span>
        ${pendCount > 0 ? `<span class="dw-stat-pend">⏳ ${pendCount}</span>` : ''}
      `;
    }
    if (detailsBtn) {
      detailsBtn.style.display = lastAuditResults.size > 0 ? 'inline-flex' : 'none';
    }
    if (copyBtn) {
      copyBtn.style.display = exclCount > 0 ? 'inline-flex' : 'none';
      copyBtn.textContent = `Copiar Exclusões (${exclCount})`;
    }
    renderDetailsDrawer();
  }

  function copyExclusions() {
    const toExclude = [];
    lastAuditResults.forEach((res) => {
      if (res.exclude_advised || res.status === 'exclude_advised') {
        if (res.target_key) {
          if (res.target_key.startsWith('yt:video:')) {
            toExclude.push('https://www.youtube.com/watch?v=' + res.target_key.slice('yt:video:'.length));
          } else if (res.target_key.startsWith('yt:uc')) {
            const cid = res.metrics?.yt_channel_id || res.target_key.slice(3);
            toExclude.push('https://www.youtube.com/channel/' + cid);
          } else {
            toExclude.push(res.target_key.replace(/^(app:|ios:|yt:name:|yt:)/, ''));
          }
        }
      }
    });
    const unique = Array.from(new Set(toExclude));
    if (unique.length === 0) return;

    navigator.clipboard.writeText(unique.join('\n')).then(() => {
      const btn = document.getElementById('dwBtnCopyExclusions');
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = `✓ ${unique.length} copiados!`;
        setTimeout(() => {
          btn.textContent = orig;
        }, 2000);
      }
    });
  }

  async function sendCheckRequest(payload, mode) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { action: 'dw_check_placements', placements: payload, mode },
        resolve
      );
    });
  }

  async function runAudit(onlyNew = false) {
    if (isScanning) return;
    const allItems = extractPlacementsFromDOM();
    if (allItems.length === 0) {
      return { success: false, error: 'Nenhum posicionamento detetado na tabela atual do Google Ads.' };
    }

    reapplyKnownBadges(allItems);
    hasStartedAudit = true;

    const items = onlyNew
      ? allItems.filter((it) => !lastAuditResults.has(it.id))
      : allItems;

    if (items.length === 0) {
      return {
        success: true,
        total: allItems.length,
        results: Array.from(lastAuditResults.values())
      };
    }

    isScanning = true;
    const btn = document.getElementById('dwBtnAuditNow');
    if (btn) {
      btn.disabled = true;
      btn.textContent = `A verificar (${items.length})...`;
    }

    const itemById = new Map(items.map((it) => [it.id, it]));

    try {
      // PASSO 1 (RÁPIDO): Consultar BD pub.ong, Whitelist, Bad TLDs e Threat Repos imediatamente
      setProgressMessage(`⚡ A consultar base de dados pub.ong e whitelists para ${items.length} posicionamentos...`);
      const pendingItems = [];
      const fastChunkSize = 200;

      for (let i = 0; i < items.length; i += fastChunkSize) {
        const chunk = items.slice(i, i + fastChunkSize);
        const payload = chunk.map((it) => ({
          id: it.id,
          value: it.value,
          url: it.url,
          type: it.type,
          label: it.label
        }));

        const response = await sendCheckRequest(payload, 'fast');
        if (response && response.success && Array.isArray(response.results)) {
          response.results.forEach((res) => {
            lastAuditResults.set(res.id, res);
            const matched = itemById.get(res.id);
            if (matched && Array.isArray(matched.cellElements)) {
              matched.cellElements.forEach((cell) => applyBadgeToCell(cell, res));
            }
            if (res.status === 'pending_external' && matched) {
              pendingItems.push(matched);
            }
          });
          updateStatsUI();
        } else {
          setProgressMessage(`⚠️ Erro na consulta rápida: ${response?.error || 'Falha de ligação'}`);
          return { success: false, error: response?.error || 'Erro na verificação rápida' };
        }
      }

      // PASSO 2 (EXTERNO EM LOTE): Verificação Externa no Servidor (SEMrush / Antiguidade / Lojas de Apps)
      if (pendingItems.length > 0) {
        const resolvedFast = items.length - pendingItems.length;
        const batchSize = 20;
        const totalBatches = Math.ceil(pendingItems.length / batchSize);

        for (let b = 0; b < totalBatches; b++) {
          const batch = pendingItems.slice(b * batchSize, (b + 1) * batchSize);
          setProgressMessage(
            `🔍 ${resolvedFast} já resolvidos da BD. Lote ${b + 1}/${totalBatches}: a analisar ${batch.length} novos via servidor pub.ong (SEMrush, Antiguidade e Lojas de Apps)...`
          );

          const payload = batch.map((it) => ({
            id: it.id,
            value: it.value,
            url: it.url,
            type: it.type,
            label: it.label
          }));

          const response = await sendCheckRequest(payload, 'full');
          if (response && response.success && Array.isArray(response.results)) {
            response.results.forEach((res) => {
              lastAuditResults.set(res.id, res);
              const matched = itemById.get(res.id);
              if (matched && Array.isArray(matched.cellElements)) {
                matched.cellElements.forEach((cell) => applyBadgeToCell(cell, res));
              }
            });
            updateStatsUI();
          } else {
            setProgressMessage(`⚠️ Erro no lote ${b + 1}: ${response?.error || 'Falha na verificação externa'}`);
          }
        }
      }

      let safeFinal = 0;
      let exclFinal = 0;
      lastAuditResults.forEach((r) => {
        if (r.exclude_advised || r.status === 'exclude_advised') exclFinal++;
        else if (r.status === 'safe') safeFinal++;
      });
      if (pendingItems.length === 0) {
        setProgressMessage(`⚡ Concluído instantaneamente via base de dados pub.ong (0 chamadas a APIs externas): ${safeFinal} seguros, ${exclFinal} exclusões aconselhadas.`);
      } else {
        setProgressMessage(`✅ Auditoria concluída: ${safeFinal} seguros, ${exclFinal} exclusões aconselhadas. Ao fazer scroll, novas linhas serão verificadas automaticamente.`);
      }

      return {
        success: true,
        total: items.length,
        results: Array.from(lastAuditResults.values())
      };
    } finally {
      isScanning = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Reverificar Posicionamentos';
      }
    }
  }

  function scheduleAutoScanForNewRows() {
    if (scrollScanTimer) clearTimeout(scrollScanTimer);
    scrollScanTimer = setTimeout(() => {
      if (!isPlacementTablePresent()) return;
      const currentItems = extractPlacementsFromDOM();
      reapplyKnownBadges(currentItems);
      if (hasStartedAudit && !isScanning) {
        const hasNew = currentItems.some((it) => !lastAuditResults.has(it.id));
        if (hasNew) {
          runAudit(true);
        }
      }
    }, 450);
  }

  // Listener para comandos vindos da Popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'dw_scan_google_ads') {
      barDismissed = false;
      renderFloatingBar();
      runAudit(false).then(sendResponse);
      return true;
    }
    if (request.action === 'dw_get_google_ads_status') {
      const items = extractPlacementsFromDOM();
      sendResponse({
        isPlacementPage: isPlacementTablePresent(),
        detectedCount: items.length,
        auditedCount: lastAuditResults.size,
        results: Array.from(lastAuditResults.values())
      });
      return true;
    }
    if (request.action === 'dw_copy_exclusions') {
      copyExclusions();
      sendResponse({ ok: true });
      return true;
    }
  });

  // Observar navegação SPA e virtual scrolling do Google Ads
  const observer = new MutationObserver(() => {
    renderFloatingBar();
    scheduleAutoScanForNewRows();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('scroll', scheduleAutoScanForNewRows, true);
  renderFloatingBar();
})();