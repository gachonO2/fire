const app = document.querySelector('#app');
const params = new URLSearchParams(location.search);
const scene = params.get('scene') || 'admin';

const api = async (path, options) => {
  const response = await fetch(path, options);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
};

const topbar = (role) => `
  <header class="topbar">
    <div class="brand"><span class="brand-mark">↗</span> 실내 대피 안내</div>
    <span class="role-chip">${role}</span>
  </header>`;

const mapSvg = (plan, route, planImage, mode = 'admin') => {
  const nodeById = new Map(plan.nodes.map(node => [node.id, node]));
  const routeEdges = new Set(route?.edges || []);
  const lines = plan.edges.map(edge => {
    const a = nodeById.get(edge.a);
    const b = nodeById.get(edge.b);
    if (!a || !b) return '';
    const active = routeEdges.has(edge.id);
    const color = active ? '#12b886' : '#2c3036';
    const opacity = active ? '1' : mode === 'admin' ? '.48' : '.14';
    const width = active ? '8' : '3';
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}" />`;
  }).join('');
  const routeDots = (route?.nodes || []).map((id, index) => {
    const node = nodeById.get(id);
    if (!node) return '';
    const isExit = node.type === 'exit';
    const r = isExit ? 10 : index === 0 ? 12 : 6;
    const fill = isExit ? '#111318' : index === 0 ? '#fff' : '#12b886';
    const stroke = index === 0 ? '#12b886' : '#fff';
    const label = index === 0 ? '현재 위치' : isExit ? '비상구' : `비콘 ${index}`;
    return `<g><circle cx="${node.x}" cy="${node.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="4" />
      <text x="${node.x}" y="${node.y - 17}" text-anchor="middle" font-family="Pretendard, sans-serif" font-size="12" font-weight="800" fill="#111318" paint-order="stroke" stroke="#fff" stroke-width="4">${label}</text></g>`;
  }).join('');
  const adminNodes = mode === 'admin' ? plan.nodes.filter(node => node.type === 'exit').map(node => `
    <g><circle cx="${node.x}" cy="${node.y}" r="9" fill="#111318" stroke="#fff" stroke-width="3" />
    <text x="${node.x + 14}" y="${node.y + 5}" font-family="Pretendard, sans-serif" font-size="12" font-weight="700" fill="#111318">비상구</text></g>`).join('') : '';
  return `<svg class="map-svg" viewBox="0 0 ${plan.image.width} ${plan.image.height}" role="img" aria-label="${plan.name} 대피 경로">
    <image href="${planImage}" x="0" y="0" width="${plan.image.width}" height="${plan.image.height}" preserveAspectRatio="xMidYMid meet" />
    <g>${lines}</g><g>${adminNodes}${routeDots}</g>
  </svg>`;
};

const renderAdmin = (plan, route, planImage) => {
  app.innerHTML = `<section class="scene">
    ${topbar('관리자 설정')}
    <div class="admin-body">
      <p class="eyebrow">FLOOR PLAN SETUP</p>
      <h1>피난안내도 객체와 연결 상태를 확인합니다</h1>
      <p class="lead">등록된 도면에서 방·복도·비상구를 확인하고, 사용자에게 제공할 대피 경로를 활성화합니다.</p>
      <div class="admin-grid">
        <article class="panel">
          <div class="panel-head"><span class="panel-title">등록된 피난안내도 · 적용 예시</span><span class="panel-meta">객체 ${plan.nodes.length}개 · 연결 ${plan.edges.length}개</span></div>
          <div class="map-wrap">${mapSvg(plan, route, planImage, 'admin')}
            <div class="map-legend"><span class="legend-pill"><i class="dot"></i> 비상구</span><span class="legend-pill"><i class="dot green"></i> 권장 경로</span></div>
          </div>
        </article>
        <aside class="steps">
          <div class="step-card"><div class="step-top"><span class="step-no">01</span><span class="check">확인 완료</span></div><h2>도면 확인</h2><p>카메라로 촬영한 도면에서 방, 복도, 출입구 위치가 올바르게 표시되었는지 확인합니다.</p></div>
          <div class="step-card"><div class="step-top"><span class="step-no">02</span><span class="check">5개 확인</span></div><h2>비상구·통로 확인</h2><p>비상구와 통로 연결 상태를 확인하고 이동이 불가능한 구간이 없는지 검토합니다.</p></div>
          <div class="step-card"><div class="step-top"><span class="step-no">03</span><span class="check">경로 계산 완료</span></div><h2>대피 경로 활성화</h2><p>확인한 피난안내도를 현재 사용 도면으로 지정합니다.</p></div>
          <button class="activate">이 도면으로 활성화됨</button>
        </aside>
      </div>
    </div>
  </section>`;
};

const renderGuardian = (plan) => {
  app.innerHTML = `<section class="scene">
    ${topbar('관리자 설정')}
    <div class="admin-body">
      <p class="eyebrow">GUARDIAN SETUP</p>
      <h1>보호자 연락망을 관리자 화면에서 등록합니다</h1>
      <p class="lead">사용자의 대피 상태와 긴급 구조 요청이 지정된 보호자에게 전달되도록 연락처를 연결합니다.</p>
      <div class="guardian-layout">
        <article class="panel guardian-copy">
          <h2>사용자 화면과 분리된<br>관리자 전용 설정입니다.</h2>
          <div class="rule-list">
            <div class="rule-row"><strong>적용 위치</strong><span>${plan.name}</span></div>
            <div class="rule-row"><strong>전달 정보</strong><span>대피 시작, 현재 위치, 경로 이탈, 구조 요청, 대피 완료 상태</span></div>
            <div class="rule-row"><strong>연락 방식</strong><span>문자 알림과 보호자 웹 화면을 통해 상태를 확인합니다.</span></div>
          </div>
        </article>
        <article class="panel form-panel">
          <h2>보호자 정보 등록</h2><p>사용자와 관계를 확인한 뒤 연락처를 저장합니다.</p>
          <div class="form-grid">
            <div class="field"><label>사용자 이름</label><div class="input">김하늘</div></div>
            <div class="field"><label>사용자 식별번호</label><div class="input">USER-06-01</div></div>
            <div class="field"><label>보호자 이름</label><div class="input">김민준</div></div>
            <div class="field"><label>관계</label><div class="input">가족</div></div>
            <div class="field full"><label>보호자 연락처</label><div class="input">010-1234-5678</div></div>
          </div>
          <div class="notice">화재경보가 감지되면 보호자에게 대피 시작 알림이 전달되며, 사용자 위치와 이동 상태가 실시간으로 갱신됩니다.</div>
          <div class="save-row"><button class="save">보호자 정보 저장</button></div>
        </article>
      </div>
    </div>
  </section>`;
};

const renderAlarm = () => {
  const heights = [26,48,75,40,102,67,124,54,91,37,118,72,132,58,99,44,112,63,87,31,74,45,106,55,84,35,66];
  app.innerHTML = `<section class="alarm-scene">
    <div class="alarm-left">
      <span class="alarm-label">AUTOMATIC FIRE ALARM DETECTION</span>
      <h1>화재경보기 소리를 감지했습니다.</h1>
      <p>화재경보기의 소리 패턴과 진폭을 함께 확인한 뒤 앱을 실행하고 즉시 대피 모드로 전환합니다.</p>
      <div class="wave">${heights.map(h => `<span style="height:${h}px"></span>`).join('')}</div>
    </div>
    <div class="alarm-right">
      <article class="alarm-card">
        <div class="alarm-mark">!</div><h2>대피 모드 실행</h2>
        <p>감지 조건이 충족되었습니다. 현재 위치를 기준으로 가장 가까운 비상구 경로를 계산합니다.</p>
        <div class="metric-list">
          <div class="metric"><span>상대 음압</span><strong>17 dB 이상</strong></div>
          <div class="metric"><span>반복 진폭</span><strong>6회 감지</strong></div>
          <div class="metric"><span>감지 상태</span><strong>화재경보 확인</strong></div>
        </div>
        <button class="mode-button">대피 안내를 시작합니다</button>
      </article>
    </div>
  </section>`;
};

const renderDirection = (plan, route) => {
  app.innerHTML = `<section class="phone-scene"><article class="phone-shell">
    <div class="phone-bar"><span class="phone-icon">×</span><span>대피 안내</span><span class="phone-icon">◖</span></div>
    <div class="phone-main">
      <div class="location">현재 위치<strong>${plan.name}</strong></div>
      <svg class="direction-arrow" viewBox="0 0 190 250" aria-label="정면 방향 화살표">
        <path d="M95 8 L181 101 H131 V238 H59 V101 H9 Z" fill="#12b886" stroke="#eafff7" stroke-width="3" stroke-linejoin="round"/>
      </svg>
      <div class="distance">4.2m</div><div class="direction">정면</div>
      <div class="destination"><small>목적지</small><strong>${route.exit.name}</strong></div>
    </div>
  </article></section>`;
};

const renderRoute = (plan, route, planImage) => {
  app.innerHTML = `<section class="route-scene">
    ${topbar('사용자 대피 화면')}
    <div class="route-body">
      <article class="instruction">
        <span class="state">대피 경로 안내 중</span><h1>정면으로<br>6걸음 이동하세요.</h1>
        <p>현재 위치와 기기 방향을 기준으로 다음 복도까지 음성·진동·화살표 안내를 제공합니다.</p>
        <div class="next-info">
          <div class="next-row"><span>현재 위치</span><strong>THE STAGE</strong></div>
          <div class="next-row"><span>남은 거리</span><strong>약 4.2m</strong></div>
          <div class="next-row"><span>목적지</span><strong>${route.exit.name}</strong></div>
        </div>
        <div class="voice">음성 안내가 재생되고 있습니다</div>
      </article>
      <article class="panel route-map-panel">
        <div class="panel-head"><span class="panel-title">등록된 피난안내도</span><span class="panel-meta">적용 예시 · ${plan.name}</span></div>
        <div class="route-map">${mapSvg(plan, route, planImage, 'route')}</div>
      </article>
    </div>
  </section>`;
};

const renderGuardianLive = (plan, route, planImage) => {
  app.innerHTML = `<section class="scene">
    ${topbar('보호자 확인 화면')}
    <div class="status-body">
      <p class="eyebrow">LIVE EVACUATION STATUS</p>
      <h1>대피자의 현재 위치와 이동 상태를 확인합니다</h1>
      <p class="lead">관리자가 사전에 연결한 보호자에게 대피 시작부터 완료까지의 상태가 전달됩니다.</p>
      <div class="status-grid">
        <article class="panel status-card">
          <span class="status-tag">대피 안내 중</span><h2>김하늘 님은<br>동측 비상구로 이동 중입니다.</h2>
          <p>앱에서 안내하는 위치와 목적지, 남은 거리가 실시간으로 갱신됩니다.</p>
          <div class="status-table">
            <div class="status-row"><span>현재 위치</span><strong>THE STAGE</strong></div>
            <div class="status-row"><span>목표 출구</span><strong>${route.exit.name}</strong></div>
            <div class="status-row"><span>남은 거리</span><strong>약 4.2m</strong></div>
            <div class="status-row"><span>마지막 갱신</span><strong>방금 전</strong></div>
          </div>
        </article>
        <article class="panel"><div class="panel-head"><span class="panel-title">등록된 피난안내도</span><span class="panel-meta">보호자 실시간 위치</span></div><div class="status-map">${mapSvg(plan, route, planImage, 'route')}</div></article>
      </div>
    </div>
  </section>`;
};

const renderSafety = (plan) => {
  app.innerHTML = `<section class="scene">
    ${topbar('안전 상태 및 보호자 알림')}
    <div class="status-body">
      <p class="eyebrow">SAFE STOP & SOS</p><h1>이동 가능한 경로가 없으면 안내를 중단하고 구조를 요청합니다</h1>
      <p class="lead">확인되지 않은 방향으로 이동시키지 않고, 사용자에게 제자리 대기를 안내한 뒤 보호자와 관리자에게 현재 상태를 전달합니다.</p>
      <div class="safety-grid">
        <article class="safety-card dark"><div class="safety-head"><span>사용자 화면</span><span>대피 안내 중단</span></div><div class="safety-content">
          <div class="stop-mark">!</div><h2>이동을 멈추고<br>현재 위치에서 대기하세요.</h2><p>안전하게 이동할 수 있는 경로를 확인하지 못했습니다. 구조 요청을 전송합니다.</p>
          <div class="safe-actions"><div class="safe-action"><span>음성 안내</span><strong>제자리 대기</strong></div><div class="safe-action"><span>현재 위치</span><strong>AI공학관 6층 코코네스쿨</strong></div></div>
        </div></article>
        <article class="safety-card"><div class="safety-head"><span>보호자 알림</span><span>긴급</span></div><div class="safety-content">
          <div class="alert-box"><strong>구조 요청이 접수되었습니다.</strong><span>대피 경로를 확인할 수 없어 사용자가 현재 위치에서 대기하고 있습니다.</span></div>
          <div class="contact-list"><div class="contact-row"><span>대상자</span><strong>김하늘</strong></div><div class="contact-row"><span>마지막 위치</span><strong>THE STAGE</strong></div><div class="contact-row"><span>건물</span><strong>${plan.name}</strong></div><div class="contact-row"><span>요청 시각</span><strong>오후 2:16</strong></div></div>
        </div></article>
      </div>
    </div>
  </section>`;
};

const renderAdminSos = (plan, route, planImage) => {
  app.innerHTML = `<section class="scene">
    ${topbar('관리자 대응 화면')}
    <div class="status-body">
      <p class="eyebrow">EMERGENCY RESPONSE</p><h1>구조 요청의 위치와 연락처를 확인합니다</h1>
      <p class="lead">관리자는 등록된 피난안내도에서 마지막 위치와 접근 경로를 확인하고 보호자에게 처리 상태를 전달합니다.</p>
      <div class="admin-sos-grid">
        <article class="panel"><div class="panel-head"><span class="panel-title">등록된 피난안내도</span><span class="panel-meta">구조 요청 위치</span></div><div class="status-map">${mapSvg(plan, route, planImage, 'route')}</div></article>
        <aside class="sos-side">
          <div class="sos-card alert"><small>새 구조 요청</small><strong>김하늘 · 이동 경로 확인 불가</strong><p>사용자 앱이 대피 안내를 중단하고 제자리 대기 상태로 전환되었습니다.</p></div>
          <div class="sos-card"><small>마지막 확인 위치</small><strong>THE STAGE</strong><p>${plan.name} · 방금 전 갱신</p></div>
          <div class="sos-card"><small>보호자 연락처</small><strong>김민준 · 010-1234-5678</strong><p>보호자 화면에도 같은 구조 요청이 전달되었습니다.</p></div>
          <div class="sos-card"><small>구조 접근 방향</small><strong>동측 비상구 · THE PLAZA 부근</strong><p>현재 위험 통로를 제외한 접근 경로를 확인합니다.</p></div>
          <button class="response-button">처리 시작 및 상태 기록</button>
        </aside>
      </div>
    </div>
  </section>`;
};

const renderExactDirection = (plan, route, planImage) => {
  app.innerHTML = `<section class="exact-phone-scene">
    <div class="ios-status"><span>18:12</span><span class="island"></span><span class="ios-icons">▥ ))) 49</span></div>
    <div class="exact-main">
      <div class="exact-location">현재 위치<strong>${plan.name}</strong></div>
      <div class="exact-arrow-box"><svg class="exact-arrow" viewBox="0 0 150 210" aria-label="정면 화살표"><path d="M75 4 L145 91 L99 91 L104 204 Q104 209 98 209 L58 209 Q52 209 52 203 L48 91 L5 91 Z" fill="#20c963"/></svg></div>
      <div class="exact-distance">${route.distance.toFixed(1)}<small>m</small></div><div class="exact-dir">정면</div>
      <div class="exact-dest">${route.exit.name} · 남은 거리 ${route.distance.toFixed(1)}m</div>
      <div class="exact-map-card">
        ${mapSvg(plan, route, planImage, 'route')}
      </div>
      <div class="exact-buttons"><span class="exact-button">×</span><span class="exact-button map">🗺️</span><span class="exact-button">🔊</span></div>
    </div>
  </section>`;
};

try {
  const plan = await api('/api/map');
  const { dataUri: planImage } = await api(`/api/plans/${encodeURIComponent(plan.id)}/image`);
  const routeData = await api('/api/route', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'R_THE_STAGE', kind: 'initial' }),
  });
  const route = routeData.route;
  if (scene === 'admin') renderAdmin(plan, route, planImage);
  else if (scene === 'guardian') renderGuardian(plan);
  else if (scene === 'alarm') renderAlarm();
  else if (scene === 'direction') renderDirection(plan, route);
  else if (scene === 'route') renderRoute(plan, route, planImage);
  else if (scene === 'guardian-live') renderGuardianLive(plan, route, planImage);
  else if (scene === 'safety') renderSafety(plan);
  else if (scene === 'admin-sos') renderAdminSos(plan, route, planImage);
  else if (scene === 'direction-exact') renderExactDirection(plan, route, planImage);
  else throw new Error(`unknown scene: ${scene}`);
} catch (error) {
  app.innerHTML = `<div class="error">화면을 불러오지 못했습니다. ${error.message}</div>`;
}
